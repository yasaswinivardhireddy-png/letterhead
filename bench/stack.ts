/** Starts a system of its own for a measurement, and helps with signing in. */
import { spawn } from "node:child_process";
import os from "node:os";

export const PORT = 4400;
export const BASE = `http://localhost:${PORT}`;
export const CONTROL = `http://127.0.0.1:${PORT + 2}`;
export const TOKEN = "token-for-measurements-only-000000";

export async function withStack<T>(work: () => Promise<T>, env: Record<string, string> = {}): Promise<T> {
  const child = spawn(process.execPath, ["scripts/stack.ts", "--fresh"], { stdio: ["ignore", "ignore", "inherit"], env: { ...process.env, BASE_PORT: String(PORT), CONTROL_TOKEN: TOKEN, ...env } });
  const ended = new Promise((resolve) => child.once("exit", resolve));
  try {
    for (let i = 0; ; i++) {
      if (await fetch(`${BASE}/readyz`).then((r) => r.ok, () => false)) break;
      if (i > 200) throw new Error("the system did not start");
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
    return await work();
  } finally {
    child.kill();
    await ended;
  }
}

export async function signIn(user: string): Promise<string> {
  const answer = await fetch(`${BASE}/api/session`, { method: "POST", redirect: "manual", headers: { "sec-fetch-site": "same-origin" }, body: new URLSearchParams({ locale: "en", user: `${user}|mer_${user.slice(0, 2)}` }) });
  return answer.headers.get("set-cookie")!.split(";")[0]!;
}

/** Share of all processors in use during one second. Measurements on a busy machine are worth little. */
export async function busy(): Promise<number> {
  const read = () => os.cpus().reduce((sum, { times }) => ({ idle: sum.idle + times.idle, all: sum.all + times.idle + times.user + times.sys + times.irq + times.nice }), { idle: 0, all: 0 });
  const before = read();
  await new Promise((resolve) => setTimeout(resolve, 1000));
  const after = read();
  return Math.round(100 * (1 - (after.idle - before.idle) / (after.all - before.all)));
}
export const machine = (): string => `${os.cpus()[0]!.model.trim()}, ${os.cpus().length} logical cores, ${os.type()}, Node ${process.versions.node}`;
export const percentile = (values: number[], q: number): number => [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.floor(values.length * q))] ?? Number.NaN;
export const output = (name: string): string | undefined => { const at = process.argv.indexOf(name); return at > 0 ? process.argv[at + 1] : undefined; };
