import { startService } from "@letterhead/node/service";
import { readFile } from "node:fs/promises";
import { connect, migrate, requireRowLevelSecurity } from "@letterhead/node/db";
import { seedDemo } from "./demo.ts";
import { riskClient } from "./risk.ts";
import { Keyring } from "./secrets.ts";
import { Operations, createGraph } from "./server.ts";

const need = (name: string): string => process.env[name] ?? (() => { throw new Error(`${name} is not set`); })();
const demo = process.env.DEMO === "1";
const db = connect(need("DATABASE_URL"));
const keyring = new Keyring(need("MASTER_KEYS"));
await requireRowLevelSecurity(db);
await migrate(db, "graph", new URL("./migrations/", import.meta.url));
if (demo) await seedDemo(db, keyring);
const own = JSON.parse(await readFile(new URL("../operations.json", import.meta.url), "utf8")) as Record<string, string>;
const handle = createGraph({ db, keyring, assessRisk: riskClient(need("RISK_URL")) }, new Operations(own, `${need("CONTROL_URL")}/v1/operations`), demo);

await startService({
  name: "graph", port: Number(process.env.PORT ?? 4101), metricsPort: Number(process.env.METRICS_PORT ?? 0), handle,
  route: (path) => (["/graphql", "/step-up", "/demo-users"].includes(path) ? path : "other"),
  ready: () => db.query("SELECT 1"), close: () => db.end(),
});
