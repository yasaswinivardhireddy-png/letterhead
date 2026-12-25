import { Breaker, Unavailable, fetchJson, log, reason, signIdentity, traceHeaders, traceId } from "@letterhead/node";
import type { Experiment } from "@letterhead/experiments";
import { type Operation, RequestFailed } from "@letterhead/sdk/contract";
import type { Manifest } from "../../control/src/releases.ts";
import type { Event } from "../../control/src/server.ts";
import type { Session } from "./session";

export type { Manifest };
export interface Live { releases: Record<string, { stable: Manifest; canary: { manifest: Manifest; share: number } | null }>; experiments: Experiment[] }

const graphBreaker = new Breaker({ name: "graph", timeoutMs: 4000 });
const controlBreaker = new Breaker({ name: "control", timeoutMs: 1500 });

async function graphHeaders(session: Session): Promise<Record<string, string>> {
  return { "content-type": "application/json", authorization: `Bearer ${await signIdentity(session)}`, ...traceHeaders() };
}

/** Passes one registered operation on to the API and returns its answer unchanged. */
export async function forwardOperation(session: Session, id: string, variables: unknown): Promise<{ data?: unknown; errors?: { extensions?: { reference?: string } }[] }> {
  const headers = await graphHeaders(session);
  return graphBreaker.run((signal) => fetchJson(`${process.env.GRAPH_URL}/graphql`, { method: "POST", signal, headers,
    body: JSON.stringify({ variables, extensions: { persistedQuery: { version: 1, sha256Hash: id } } }) }));
}

export async function askGraph<V, R>(session: Session, operation: Operation<V, R>, variables: V): Promise<R> {
  try {
    const { data, errors } = await forwardOperation(session, operation.id, variables);
    if (errors?.length || !data) throw new Error("the API returned an error");
    return data as R;
  } catch (error) {
    if (!(error instanceof Unavailable)) log("error", "operation failed", { operation: operation.name, reason: reason(error) });
    throw new RequestFailed(reason(error), traceId());
  }
}

export async function verifyCode(session: Session, code: string): Promise<"ok" | "wrong" | "locked"> {
  const headers = await graphHeaders(session);
  return (await graphBreaker.run((signal) => fetchJson<{ result: "ok" | "wrong" | "locked" }>(`${process.env.GRAPH_URL}/step-up`, { method: "POST", signal, headers, body: JSON.stringify({ code }) }))).result;
}

let live: { value: Live; at: number } | undefined;
let refreshing: Promise<void> | undefined;

/** Which releases are live. If the register is down, the last answer stays in use: old releases are better than none. */
export async function liveReleases(): Promise<Live> {
  if (!live || Date.now() - live.at > 1000) {
    refreshing ??= controlBreaker.run((signal) => fetchJson<Live>(`${process.env.CONTROL_URL}/v1/live`, { signal }))
      .then((value) => { live = { value, at: Date.now() }; }, (error) => { if (!live) throw error; log("warn", "using the last known releases", { reason: reason(error) }); live.at = Date.now(); })
      .finally(() => { refreshing = undefined; });
    await refreshing;
  }
  return live!.value;
}

/** Numbers for rollouts and experiments. Losing some is fine, making users wait for them is not. */
export function sendEvents(events: Event[]): void {
  if (!events.length) return;
  controlBreaker.run((signal) => fetchJson(`${process.env.CONTROL_URL}/v1/events`, { method: "POST", signal, body: JSON.stringify(events),
    headers: { "content-type": "application/json", authorization: `Bearer ${process.env.CONTROL_TOKEN}` } })).catch((error) => log("warn", "events lost", { count: events.length, reason: reason(error) }));
}
