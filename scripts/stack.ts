/**
 * Runs the whole system on this machine: node scripts/stack.ts [--dev] [--fresh]
 * Needs PostgreSQL (DATABASE_URL) and, without --dev, a finished `npm run build`. --fresh empties the database first.
 */
import { type ChildProcess, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import pg from "pg";
import manifest from "../package.json" with { type: "json" };

const dev = process.argv.includes("--dev");
const database = process.env.DATABASE_URL ?? "postgresql://letterhead:letterhead@127.0.0.1:5432/letterhead";
const base = Number(process.env.BASE_PORT ?? 4100);
const [shell, graph, control, risk] = [0, 1, 2, 3].map((n) => base + n);
const secret = () => randomBytes(32).toString("base64");
const env = {
  NODE_ENV: dev ? "development" : "production", NEXT_TELEMETRY_DISABLED: "1", DEMO: "1", DATABASE_URL: database, ARTIFACTS: "artifacts",
  GRAPH_URL: `http://127.0.0.1:${graph}`, CONTROL_URL: `http://127.0.0.1:${control}`, RISK_URL: `http://127.0.0.1:${risk}`,
  MASTER_KEYS: `dev=${Buffer.alloc(32, "only for development").toString("base64")}`, INTERNAL_TOKEN_SECRET: secret(), SESSION_SECRET: secret(), CONTROL_TOKEN: secret(), ...process.env,
};

if (process.argv.includes("--fresh")) {
  const client = new pg.Client(database);
  await client.connect();
  await client.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public");
  await client.end();
}

const children = new Map<string, ChildProcess>();
let stopping = false;
function stop(code: number): void {
  if (stopping) return;
  stopping = true;
  for (const child of children.values()) child.kill();
  setTimeout(() => process.exit(code), 500);
}
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) process.on(signal, () => stop(0));

async function start(name: string, file: string, port: number): Promise<void> {
  const metrics = process.env.METRICS === "1" ? port + 100 : 0;
  const child = spawn(process.execPath, ["--disable-warning=ExperimentalWarning", file], { env: { ...env, PORT: String(port), METRICS_PORT: String(metrics) }, stdio: ["ignore", "pipe", "inherit"] });
  children.set(name, child);
  child.stdout.on("data", (chunk: Buffer) => { if (process.env.QUIET !== "1") process.stdout.write(chunk); });
  child.on("exit", (code) => { if (!stopping && children.get(name) === child) { console.error(`${name} stopped with code ${code}`); stop(1); } });
  for (let i = 0; i < 300; i++) {
    if (await fetch(`http://127.0.0.1:${port}/healthz`).then((r) => r.ok, () => false)) return;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`${name} did not start`);
}

await start("risk", "scripts/risk-simulator.ts", risk!);
await start("control", "apps/control/src/main.ts", control!);
await start("graph", "apps/graph/src/main.ts", graph!);
const running = (await (await fetch(`http://127.0.0.1:${control}/v1/live`)).json()) as { releases: Record<string, unknown> };
for (const app of ["profile", "payouts"]) {
  if (running.releases[app]) continue;
  const answer = await fetch(`http://127.0.0.1:${control}/v1/releases`, { method: "POST", headers: { authorization: `Bearer ${env.CONTROL_TOKEN}` }, body: JSON.stringify({ app, version: manifest.version }) });
  if (!answer.ok) throw new Error(`cannot publish ${app}: ${await answer.text()}`);
}
await start("shell", "apps/shell/server.ts", shell!);
// For tests that check what happens when a service is gone: PUT /graph/stop, PUT /graph/start
if (process.env.FAILURE_TESTS === "1") {
  const files = { graph: ["apps/graph/src/main.ts", graph], control: ["apps/control/src/main.ts", control] } as const;
  createServer((request, response) => {
    const [, name, action] = (request.url ?? "").split("/") as [string, keyof typeof files, string];
    const child = children.get(name);
    const done = action === "start" ? start(name, files[name][0], files[name][1]!) : new Promise<void>((resolve) => { children.delete(name); child?.once("exit", () => resolve()); child?.kill(); });
    void done.then(() => response.end("ok"), (error) => { response.statusCode = 500; response.end(String(error)); });
  }).listen(base + 9);
}
console.log(`\nLetterhead is running: http://localhost:${shell}\nAuthenticator code of a user: node apps/graph/src/demo.ts in-owner\n`);
