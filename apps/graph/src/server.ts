import { type Identity, fetchJson, log, reason, span, traceId, verifyIdentity } from "@letterhead/node";
import { readBody, sendJson } from "@letterhead/node/service";
import type { Values } from "@letterhead/core";
import { usePersistedOperations } from "@graphql-yoga/plugin-persisted-operations";
import { GraphQLError } from "graphql";
import { type Plugin, createSchema, createYoga } from "graphql-yoga";
import { readFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { setTimeout as sleep } from "node:timers/promises";
import { Counter, Histogram } from "prom-client";
import { rulesFor } from "@letterhead/core";
import { demoUsers } from "./demo.ts";
import type { ChangeResult, Resolvers, ResolversTypes } from "./generated.ts";
import { type Outcome, STEP_UP_MINUTES, SettingsService } from "./settings.ts";
import type { Deps } from "./settings.ts";
import { verifyCode } from "./step-up.ts";

export interface Context { who: Identity; service: SettingsService }

const operations = new Histogram({ name: "graph_operation_seconds", help: "Time to run one operation", labelNames: ["operation", "outcome"], buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5] });
const changes = new Counter({ name: "settings_changes_total", help: "Attempts to change settings", labelNames: ["action", "outcome"] });

const toValues = (fields: readonly { field: string; value: string }[]): Values => Object.fromEntries(fields.map((f) => [f.field, f.value]));

function result(action: string, outcome: Outcome): ResolversTypes["ChangeResult"] {
  changes.inc({ action, outcome: outcome.kind });
  const __typename = outcome.kind;
  if (outcome.kind === "Rejected") return { __typename, problems: Object.entries(outcome.problems).map(([field, problem]) => ({ field, problem })) } as never;
  if (outcome.kind === "StepUpRequired") return { __typename, validForMinutes: STEP_UP_MINUTES } as never;
  const { kind: _, ...rest } = outcome;
  return { __typename, ...rest } as never;
}

/** Failures count for the SLO; a wrong postal code does not. */
async function attempt(action: string, work: Promise<Outcome>): Promise<ResolversTypes["ChangeResult"]> {
  try {
    return result(action, await work);
  } catch (error) {
    changes.inc({ action, outcome: "Failed" });
    throw error;
  }
}

const resolvers: Resolvers<Context> = {
  Query: { settings: (_, __, { who, service }) => service.read(who) },
  Mutation: {
    updateProfile: (_, { input: { key, version, address, taxId, legalName, tradingName, supportEmail } }, { who, service }) => attempt("UPDATE_PROFILE",
      service.updateProfile(who, { key, version, names: { legalName, tradingName, supportEmail }, address: toValues(address), taxId: taxId ?? null })),
    replaceAccount: (_, { input }, { who, service }) => attempt("REPLACE_ACCOUNT", service.replaceAccount(who, { ...input, bank: toValues(input.bank) })),
    setSchedule: (_, { input }, { who, service }) => attempt("SET_SCHEDULE", service.setSchedule(who, input)),
    confirmDetails: (_, { input }, { who, service }) => attempt("CONFIRM_DETAILS", service.confirmDetails(who, input.key)),
  },
  ChangeResult: { __resolveType: (value) => (value as ChangeResult).__typename! },
  Settings: {
    merchant: ({ merchant }) => ({ id: merchant.id, country: merchant.country, currency: rulesFor(merchant.country).currency }),
    viewer: ({ user }) => ({ name: user.name, role: user.role }),
    profile: ({ profile: p }) => ({ version: p.version, legalName: p.legal_name, legalNameInReview: p.legal_name_in_review, tradingName: p.trading_name,
      supportEmail: p.support_email, address: Object.entries(p.address).map(([field, value]) => ({ field, value })), taxIdEnding: p.tax_id_ending }),
    payouts: ({ payouts: p }) => ({ version: p.version, schedule: p.schedule, account: { holder: p.holder, ending: p.ending, status: p.status,
      pausedUntil: p.paused_until && p.paused_until.getTime() > Date.now() ? p.paused_until.toISOString() : null } }),
    confirmation: ({ merchant }) => {
      const due = new Date(merchant.confirmed_at);
      due.setUTCMonth(due.getUTCMonth() + rulesFor(merchant.country).confirmEveryMonths);
      return { dueAt: due.toISOString(), overdue: due.getTime() < Date.now() };
    },
    activity: async (_, { first }, { who, service }) => (await service.activity(who, first ?? 20)).map((a) => ({ ...a, id: a.key, at: a.at.toISOString() })),
  },
};

/** The operations of every release that may be in use. A new release brings its own, so unknown ids trigger a refresh. */
export class Operations {
  #known: Record<string, string>;
  readonly #source: string | null;
  #refreshing: Promise<void> | undefined;
  #refreshed = 0;
  constructor(own: Record<string, string>, source: string | null = null) { this.#known = own; this.#source = source; }

  async find(id: string): Promise<string | null> {
    // Everyone who arrives with the first requests of a new release waits for the same refresh.
    if (!Object.hasOwn(this.#known, id) && this.#source) {
      this.#refreshing ??= this.#refresh(this.#source);
      await this.#refreshing;
    }
    return Object.hasOwn(this.#known, id) ? this.#known[id]! : null;
  }

  /** At most once a second, however many unknown ids arrive. */
  async #refresh(source: string): Promise<void> {
    try {
      await sleep(Math.max(0, this.#refreshed + 1000 - Date.now()));
      this.#known = { ...this.#known, ...(await fetchJson<Record<string, string>>(source, { signal: AbortSignal.timeout(2000) })) };
    } catch (error) {
      log("warn", "cannot refresh operations", { reason: reason(error) });
    } finally {
      this.#refreshed = Date.now();
      this.#refreshing = undefined;
    }
  }
}

/** Details of unexpected failures stay in our logs. The user gets a reference that leads to them. */
function maskError(error: unknown, message: string): Error {
  // Compared by name, because libraries may bring their own copy of the class.
  const planned = (e: unknown): e is GraphQLError => e instanceof Error && e.name === "GraphQLError";
  const cause = planned(error) ? error.originalError : error;
  if (planned(error) && (!cause || planned(cause))) return error;
  log("error", "operation failed", { reason: reason(cause) });
  return new GraphQLError(message, { extensions: { code: "INTERNAL", reference: traceId() } });
}

export function createGraph(deps: Deps, known: Operations, demo: boolean) {
  const service = new SettingsService(deps);
  const measure: Plugin<Context> = {
    onExecute({ args }) {
      const name = (args.document.definitions[0] as { name?: { value: string } }).name?.value ?? "unnamed";
      const done = operations.startTimer({ operation: name });
      return { onExecuteDone: ({ result: r }) => { done({ outcome: "errors" in r && r.errors?.length ? "error" : "ok" }); } };
    },
  };
  const yoga = createYoga<{ who: Identity }, Context>({
    schema: createSchema<Context>({ typeDefs: readFileSync(new URL("../schema.graphql", import.meta.url), "utf8"), resolvers }),
    context: ({ who }) => ({ who, service }), graphqlEndpoint: "/graphql", landingPage: false, graphiql: false, logging: false,
    // biome-ignore lint/correctness/useHookAtTopLevel: a plugin for the API, not a React hook
    plugins: [usePersistedOperations({ getPersistedOperation: (id) => known.find(id), skipDocumentValidation: false }), measure],
    maskedErrors: { maskError },
  });

  return async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
    const path = request.url?.split("?")[0];
    if (demo && path === "/demo-users") return sendJson(response, 200, demoUsers());
    const who = await verifyIdentity(request.headers.authorization);
    if (!who) return sendJson(response, 401, { error: "no valid identity" });
    if (path === "/step-up" && request.method === "POST") {
      const { code } = JSON.parse(await readBody(request, 1024)) as { code?: unknown };
      const answer = await span("step up", {}, () => verifyCode(deps.db, deps.keyring, who, String(code ?? ""), deps.now?.()));
      return sendJson(response, 200, { result: answer });
    }
    if (path !== "/graphql" || request.method !== "POST") return sendJson(response, 404, { error: "not found" });
    const answer = await yoga.fetch(new Request("http://graph/graphql", { method: "POST", headers: { "content-type": "application/json", accept: "application/json" }, body: await readBody(request) }), { who });
    response.writeHead(answer.status, { "content-type": "application/json", "cache-control": "no-store" }).end(await answer.text());
  };
}
