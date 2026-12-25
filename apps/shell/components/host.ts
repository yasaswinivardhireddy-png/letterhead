/** The browser side of what the shell offers to micro-frontends. */
import { type Host, RequestFailed } from "@letterhead/sdk/contract";
import { report } from "./events";

/** Queries are repeated once. Changes never are: the user decides, and the key of the change makes that safe. */
async function post<T>(url: string, body: unknown, attempts: number): Promise<T> {
  let failure = new RequestFailed("no connection", "");
  for (let attempt = 0; attempt < attempts; attempt++) {
    if (attempt) await new Promise((resolve) => setTimeout(resolve, 300 + Math.random() * 700));
    try {
      const response = await fetch(url, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(10_000) });
      if (response.status === 401) { location.reload(); return await new Promise(() => {}); }
      const answer = (await response.json()) as { data?: unknown; result?: unknown; reference?: string; errors?: { extensions?: { reference?: string } }[] };
      if (response.ok && !answer.errors?.length) return answer as T;
      failure = new RequestFailed(`HTTP ${response.status}`, answer.reference ?? answer.errors?.[0]?.extensions?.reference ?? "");
    } catch (error) {
      failure = new RequestFailed(String(error), "");
    }
  }
  throw failure;
}

const exposed = new Set<string>();
const drafts = new Map<string, Record<string, string>>();
export const host: Host = {
  graph: async ({ id, kind }, variables) => (await post<{ data: never }>("/api/graph", { id, variables }, kind === "query" ? 2 : 1)).data,
  verifyCode: async (code) => (await post<{ result: "ok" | "wrong" | "locked" }>("/api/step-up", { code }, 1)).result,
  expose(experiment) { if (!exposed.has(experiment)) { exposed.add(experiment); report({ kind: "exposure", experiment }); } },
  goal: (goal) => report({ kind: "goal", goal }),
  draft(form) {
    const draft = drafts.get(form) ?? {};
    drafts.set(form, draft);
    return draft;
  },
};
