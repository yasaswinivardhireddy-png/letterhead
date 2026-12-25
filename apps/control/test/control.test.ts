import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { type Server, createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { connect, migrate } from "@letterhead/node/db";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Releases, STAGES } from "../src/releases.ts";
import { createControl } from "../src/server.ts";

const db = connect(process.env.TEST_DATABASE_URL ?? "postgresql://letterhead:letterhead@127.0.0.1:55433/letterhead_test", 30_000);
let releases: Releases;
let server: Server;
let url: string;

beforeAll(async () => {
  await migrate(db, "control", new URL("../src/migrations/", import.meta.url));
  const artifacts = await mkdtemp(path.join(tmpdir(), "artifacts-"));
  for (const version of ["1.0.0", "1.1.0", "1.2.0"]) {
    await mkdir(path.join(artifacts, "profile", version), { recursive: true });
    await writeFile(path.join(artifacts, "profile", version, "release.json"), JSON.stringify({ app: "profile", version, operations: { [`op-${version}`]: "query" } }));
  }
  releases = new Releases(db);
  const handle = createControl({ db, releases, artifacts, token: "secret" });
  server = createServer((request, response) => void handle(request, response)).listen(0);
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => { server.close(); await db.end(); });
beforeEach(async () => { await db.query("TRUNCATE releases, sessions, exposures, goals"); await releases.refresh(); });

const post = (what: string, body: unknown, token = "secret") => fetch(`${url}/v1/${what}`, { method: "POST", headers: { authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
const get = async (what: string) => (await fetch(`${url}${what}`)).json() as Promise<any>;
const publish = (version: string) => post("releases", { app: "profile", version });
/** Page views as they arrive in production: mostly the stable release. */
let session = 0;
async function traffic(views: number, canaryFails: (n: number) => boolean) {
  for (let n = 0; n < views; n++) {
    const { stable, canary } = releases.live().profile!;
    const onCanary = canary && n % 5 === 0;
    await releases.view("profile", (onCanary ? canary.manifest : stable).version, `s${session++}`, onCanary ? canaryFails(n) : false);
  }
}

describe("rollouts", () => {
  it("move a healthy release step by step to everybody", async () => {
    expect(await (await publish("1.0.0")).json()).toEqual({ status: "stable" });
    expect(await (await publish("1.1.0")).json()).toEqual({ status: "canary" });
    const seen = new Set<number>();
    for (let round = 0; round < 60 && releases.live().profile!.canary; round++) { seen.add(releases.live().profile!.canary!.share); await traffic(200, () => false); }
    expect([...seen]).toEqual(STAGES);
    expect((await get("/v1/live")).releases.profile).toMatchObject({ stable: { version: "1.1.0" }, canary: null });
  });

  it("roll back a broken release after a few views, and remember why", async () => {
    await publish("1.0.0"); await publish("1.1.0");
    await traffic(60, () => true);
    const [stable, broken] = await get("/v1/releases");
    expect(stable).toMatchObject({ version: "1.0.0", status: "stable" });
    expect(broken).toMatchObject({ version: "1.1.0", status: "rolled back" });
    expect(broken.canary.views).toBeLessThanOrEqual(6);
    expect(broken.reason).toMatch(/^\d of \d views failed, stable 0 of \d+$/);
    // Browsers that already loaded it can still save.
    expect(await get("/v1/operations")).toHaveProperty("op-1.1.0");
  });

  it("keep their evidence when the service restarts", async () => {
    await publish("1.0.0"); await publish("1.1.0");
    await traffic(500, () => false);
    await releases.save();
    const restarted = new Releases(db);
    await restarted.refresh();
    expect(restarted.overview()).toEqual(releases.overview());
    expect((restarted.overview()[1] as any).canary.views).toBe(100);
  });

  it("count a session once, so one broken browser cannot stop a release", async () => {
    await publish("1.0.0"); await publish("1.1.0");
    for (let n = 0; n < 300; n++) { await releases.view("profile", "1.1.0", "same", true); await releases.view("profile", "1.0.0", `other${n}`, false); }
    expect(releases.live().profile!.canary).not.toBeNull();
  });

  it("replace a canary by a newer one, and refuse to publish a version twice", async () => {
    await publish("1.0.0"); await publish("1.1.0"); await publish("1.2.0");
    expect(releases.live().profile!.canary!.manifest.version).toBe("1.2.0");
    await expect(releases.publish({ app: "profile", version: "1.2.0" } as never)).rejects.toThrow();
    expect(releases.live().profile!.canary!.manifest.version).toBe("1.2.0");
  });
});

it("reports experiments from first exposures and later goals only", async () => {
  const send = async (events: object[]) => { for (let i = 0; i < events.length; i += 100) await post("events", events.slice(i, i + 100)); };
  const units = Array.from({ length: 400 }, (_, n) => `u${n}`);
  await post("events", [{ kind: "goal", goal: "profile-saved", unit: "u0" }]);
  await send(units.flatMap((unit, n) => { const e = { kind: "exposure", experiment: "validation-timing", unit, variant: n % 2 ? "on-blur" : "on-submit" }; return [e, e]; }));
  await send(units.filter((_, n) => n % 2 && n % 4 === 1).map((unit) => ({ kind: "goal", goal: "profile-saved", unit })));
  expect(await get("/v1/experiments/validation-timing")).toMatchObject({ arms: { "on-submit": { users: 200, conversions: 0 }, "on-blur": { users: 200, conversions: 100 } }, result: { verdict: "too early", balanced: true } });
});

it("serves only published files, and changes nothing without the token", async () => {
  expect((await fetch(`${url}/files/profile/1.0.0/release.json`)).headers.get("cache-control")).toContain("immutable");
  for (const bad of ["/files/profile/1.0.0/..%2f..%2fsecret", "/files/../x/y", "/files/profile/1.0.0/none.js", "/files/profile"]) expect((await fetch(url + bad)).status, bad).toBe(404);
  expect((await post("releases", { app: "profile", version: "1.0.0" }, "wrong")).status).toBe(401);
  expect((await post("releases", { app: "../x", version: "1.0.0" })).status).toBe(422);
});
