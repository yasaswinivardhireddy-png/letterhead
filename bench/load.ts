/**
 * How long do pages and API calls take while requests arrive at a fixed rate? The rate does not drop when the server
 * gets slow, so waiting time counts, as it does for real users.
 *
 * Usage: node bench/load.ts [pages per second] [--json file]
 */
import { writeFileSync } from "node:fs";
import { Agent, setGlobalDispatcher } from "undici";
import { ProfileSettings } from "../apps/profile/src/generated.ts";
import { BASE, busy, machine, output, percentile, signIn, withStack } from "./stack.ts";

const rate = Number(process.argv[2] ?? 100);
const SECONDS = 20;
setGlobalDispatcher(new Agent({ connections: 256 }));

async function run(send: () => Promise<Response>, perSecond: number, seconds: number) {
  const times: number[] = [];
  let failed = 0;
  const start = performance.now();
  await Promise.all(Array.from({ length: perSecond * seconds }, async (_, n) => {
    const due = start + (n * 1000) / perSecond;
    await new Promise((resolve) => setTimeout(resolve, Math.max(0, due - performance.now())));
    try { const answer = await send(); await answer.arrayBuffer(); if (!answer.ok) failed++; } catch { failed++; }
    times.push(performance.now() - due);
  }));
  return { perSecond, requests: times.length, failed, p50_ms: Math.round(percentile(times, 0.5)), p95_ms: Math.round(percentile(times, 0.95)), p99_ms: Math.round(percentile(times, 0.99)) };
}

const result = await withStack(async () => {
  const cookies = await Promise.all(["in", "us", "gb", "de", "ae"].flatMap((c) => ["owner", "finance", "viewer"].map((role) => signIn(`${c}-${role}`))));
  let next = 0;
  const cookie = () => cookies[next++ % cookies.length]!;
  const page = () => fetch(`${BASE}/en/settings/profile`, { headers: { cookie: cookie() } });
  const query = () => fetch(`${BASE}/api/graph`, { method: "POST", headers: { cookie: cookie(), "sec-fetch-site": "same-origin", "content-type": "application/json" }, body: JSON.stringify({ id: ProfileSettings.id, variables: {} }) });
  await run(page, 30, 5); // warm up
  const busyBefore = await busy();
  return { machine: machine(), otherLoadPercent: busyBefore, pages: await run(page, rate, SECONDS), queries: await run(query, rate * 2, SECONDS) };
});
console.log(result);
const file = output("--json");
if (file) writeFileSync(file, `${JSON.stringify(result, null, 2)}\n`);
process.exit(result.pages.failed + result.queries.failed === 0 ? 0 : 1);
