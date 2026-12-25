/** Runs Next.js inside our own HTTP server, which adds metrics, tracing and a clean shutdown. */
import { AsyncLocalStorage } from "node:async_hooks";
import type { ServerResponse } from "node:http";
import { startService } from "@letterhead/node/service";
import next from "next";

const app = next({ dev: process.env.NODE_ENV !== "production", dir: import.meta.dirname });
await app.prepare();
const handle = app.getRequestHandler();
// Lets a page answer with status 503 when it can only show an error. See lib/status.ts.
const responses = new AsyncLocalStorage<ServerResponse>();
Object.assign(globalThis, { letterheadResponses: responses });

await startService({
  name: "shell", port: Number(process.env.PORT ?? 4100), metricsPort: Number(process.env.METRICS_PORT ?? 0),
  handle: (request, response) => responses.run(response, () => handle(request, response)),
  route(path) {
    const [, first = "", second = "", third = ""] = path.split("/");
    if (second === "settings" && ["profile", "payouts", "activity"].includes(third)) return `settings/${third}`;
    if (first === "api") return ["graph", "step-up", "session", "events"].includes(second) ? `api/${second}` : "other";
    return second === "sign-in" ? "sign-in" : first === "mf" || first === "_next" ? "files" : "other";
  },
  ready: async () => { if (!(await fetch(`${process.env.CONTROL_URL}/healthz`, { signal: AbortSignal.timeout(1000) })).ok) throw new Error("control is not ready"); },
  close: () => app.close(),
});
