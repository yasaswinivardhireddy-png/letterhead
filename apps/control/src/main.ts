import { log, reason } from "@letterhead/node";
import { connect, migrate } from "@letterhead/node/db";
import { startService } from "@letterhead/node/service";
import { Releases } from "./releases.ts";
import { createControl } from "./server.ts";

const need = (name: string): string => process.env[name] ?? (() => { throw new Error(`${name} is not set`); })();
const db = connect(need("DATABASE_URL"));
await migrate(db, "control", new URL("./migrations/", import.meta.url));
const releases = new Releases(db);
await releases.refresh();
const timer = setInterval(() => void releases.save().catch((error) => log("warn", "cannot save evidence", { reason: reason(error) })), 1000);

await startService({
  name: "control", port: Number(process.env.PORT ?? 4102), metricsPort: Number(process.env.METRICS_PORT ?? 0),
  handle: createControl({ db, releases, artifacts: need("ARTIFACTS"), token: need("CONTROL_TOKEN") }),
  route: (path) => (path.startsWith("/files/") ? "/files" : /^\/v1\/[a-z]+/.exec(path)?.[0] ?? "other"),
  ready: () => db.query("SELECT 1"), close: async () => { clearInterval(timer); await releases.save(); await db.end(); },
});
