/**
 * Fire drill: publishes a broken micro-frontend under traffic and measures how it is stopped.
 * Each session signs in, opens the page and reports what a real browser would report. e2e/4-failures.spec.ts shows with a
 * real browser that the affected users get the stable release instead.
 *
 * Usage: node bench/drill.ts [drills] [--json file]    Who gets the broken release is chance, so one drill says little.
 */
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { BASE, CONTROL, TOKEN, output, percentile, signIn, withStack } from "./stack.ts";

const drills = Number(process.argv[2]) || 1;
const SESSIONS_PER_SECOND = 30;
const version = "2.0.0";
execFileSync(process.execPath, ["scripts/build-remote.ts", "profile", version], { env: { ...process.env, LETTERHEAD_BREAK: "load" } });

const drill = () => withStack(async () => {
  let [sessions, broken, errors] = [0, 0, 0];
  let publishedAt = Number.POSITIVE_INFINITY;
  async function session(): Promise<void> {
    const cookie = await signIn("in-owner");
    const page = await fetch(`${BASE}/en/settings/profile`, { headers: { cookie } });
    const html = await page.text();
    if (page.status !== 200 || !html.includes("Legal name of the business")) errors++;
    const gotBroken = html.includes(`/mf/profile/${version}/`);
    if (performance.now() > publishedAt) { sessions++; broken += Number(gotBroken); }
    const events = [...(gotBroken ? [{ kind: "view", app: "profile", version, failed: true }] : []), { kind: "view", app: "profile", version: "1.0.0", failed: false }];
    await fetch(`${BASE}/api/events`, { method: "POST", headers: { cookie, "sec-fetch-site": "same-origin", "content-type": "application/json" }, body: JSON.stringify(events) });
  }
  const running = new Set<Promise<void>>();
  const timer = setInterval(() => { const one = session().catch(() => { errors++; }).finally(() => running.delete(one)); running.add(one); }, 1000 / SESSIONS_PER_SECOND);
  await new Promise((resolve) => setTimeout(resolve, 3000));

  const answer = await fetch(`${CONTROL}/v1/releases`, { method: "POST", headers: { authorization: `Bearer ${TOKEN}` }, body: JSON.stringify({ app: "profile", version }) });
  if (!answer.ok) throw new Error(await answer.text());
  publishedAt = performance.now();
  let stoppedAfter = 0;
  let reason = "";
  while (!stoppedAfter) {
    if (performance.now() - publishedAt > 120_000) throw new Error("the broken release was not stopped");
    await new Promise((resolve) => setTimeout(resolve, 50));
    const releases = (await (await fetch(`${CONTROL}/v1/releases`)).json()) as { version: string; status: string; reason: string }[];
    const canary = releases.find((r) => r.version === version);
    if (canary?.status === "rolled back") { stoppedAfter = performance.now() - publishedAt; reason = canary.reason; }
  }
  await new Promise((resolve) => setTimeout(resolve, 5000)); // the shell asks for releases once a second
  clearInterval(timer);
  await Promise.all(running);
  return { secondsUntilRollback: Number((stoppedAfter / 1000).toFixed(1)), decision: reason, sessionsWithBrokenRelease: broken, sessions, pagesWithoutSettings: errors };
});

const results: Awaited<ReturnType<typeof drill>>[] = [];
for (let i = 0; i < drills; i++) results.push(await drill());
console.table(results);
const sum = (key: "sessionsWithBrokenRelease" | "sessions" | "pagesWithoutSettings") => results.reduce((total, r) => total + r[key], 0);
const seconds = results.map((r) => r.secondsUntilRollback);
const result = { drills, sessionsPerSecond: SESSIONS_PER_SECOND, medianSecondsUntilRollback: percentile(seconds, 0.5), slowest: Math.max(...seconds),
  sessionsWithBrokenRelease: sum("sessionsWithBrokenRelease"), sessions: sum("sessions"), pagesWithoutSettings: sum("pagesWithoutSettings") };
console.log(result);
const file = output("--json");
if (file) writeFileSync(file, `${JSON.stringify({ ...result, results }, null, 2)}\n`);
process.exit(result.pagesWithoutSettings === 0 ? 0 : 1);
