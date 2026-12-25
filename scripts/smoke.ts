/** Checks the running containers from outside, including what monitoring sees: node scripts/smoke.ts */
import { ProfileSettings } from "../apps/profile/src/generated.ts";

const SHELL = "http://localhost:4100";
async function until(what: string, check: () => Promise<boolean>, seconds = 60): Promise<void> {
  for (const end = Date.now() + seconds * 1000; Date.now() < end; ) {
    if (await check().catch(() => false)) return console.log(`ok: ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`FAILED: ${what}`);
}
const json = async <T>(url: string, init?: RequestInit): Promise<T> => (await (await fetch(url, init)).json()) as T;

const answer = await fetch(`${SHELL}/api/session`, { method: "POST", redirect: "manual", headers: { "sec-fetch-site": "same-origin" }, body: new URLSearchParams({ locale: "en", user: "in-owner|mer_in" }) });
const headers = { cookie: answer.headers.get("set-cookie")!.split(";")[0]!, "sec-fetch-site": "same-origin", "content-type": "application/json" };

await until("the server renders the settings", async () => (await (await fetch(`${SHELL}/en/settings/profile`, { headers })).text()).includes('value="Chai Point"'));
await until("the API answers through the shell", async () => (await json<{ data: { settings: { merchant: { country: string } } } }>(`${SHELL}/api/graph`,
  { method: "POST", headers, body: JSON.stringify({ id: ProfileSettings.id, variables: {} }) })).data.settings.merchant.country === "IN");
await fetch(`${SHELL}/api/events`, { method: "POST", headers, body: JSON.stringify([{ kind: "vital", name: "LCP", value: 900, page: "profile" }, { kind: "view", app: "profile", version: "1.0.0", failed: false }]) });

interface Targets { data: { activeTargets: { health: string }[] } }
await until("Prometheus reads all three services", async () => (await json<Targets>("http://localhost:9090/api/v1/targets")).data.activeTargets.filter((t) => t.health === "up").length === 3);
interface Rules { data: { groups: { rules: { health: string }[] }[] } }
await until("all alert rules evaluate", async () => { const rules = (await json<Rules>("http://localhost:9090/api/v1/rules")).data.groups.flatMap((g) => g.rules); return rules.length > 40 && rules.every((r) => r.health === "ok"); });
await until("Grafana has the dashboard", async () => (await json<{ dashboard: { panels: unknown[] } }>("http://localhost:3000/api/dashboards/uid/letterhead")).dashboard.panels.length === 10);
interface Traces { data: { spans: { operationName: string }[]; processes: Record<string, { serviceName: string }> }[] }
await until("one trace leads from the page to the API", async () => (await json<Traces>("http://localhost:16686/api/traces?service=shell&limit=50")).data.some((trace) =>
  Object.values(trace.processes).some((p) => p.serviceName === "graph") && trace.spans.some((s) => s.operationName === "render profile")));
