import { readBody, sendJson } from "@letterhead/node/service";
import { timingSafeEqual } from "node:crypto";
import { createReadStream } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";
import type { Pool } from "pg";
import { EXPERIMENTS, report } from "./experiments.ts";
import type { Manifest, Releases } from "./releases.ts";

export type Event =
  | { kind: "view"; app: string; version: string; session: string; failed: boolean }
  | { kind: "exposure"; experiment: string; unit: string; variant: string }
  | { kind: "goal"; goal: string; unit: string };

const TYPES: Record<string, string> = { ".js": "text/javascript", ".css": "text/css", ".cjs": "text/javascript", ".json": "application/json" };
const NAME = /^[a-z][a-z0-9-]{0,40}$/;
const VERSION = /^\d+\.\d+\.\d+(-[a-z0-9.]{1,20})?$/;

export function createControl({ db, releases, artifacts, token }: { db: Pool; releases: Releases; artifacts: string; token: string }) {
  const trusted = (request: IncomingMessage): boolean => {
    const [given, expected] = [Buffer.from(request.headers.authorization ?? ""), Buffer.from(`Bearer ${token}`)];
    return given.length === expected.length && timingSafeEqual(given, expected);
  };

  async function file(response: ServerResponse, [app, version, name]: string[]): Promise<void> {
    if (!app || !version || !name || !NAME.test(app) || !VERSION.test(version) || !/^[\w.-]+$/.test(name)) return sendJson(response, 404, {});
    const target = path.join(artifacts, app, version, name);
    const info = await stat(target).catch(() => null);
    if (!info?.isFile()) return sendJson(response, 404, {});
    // A published version never changes, so browsers may keep it for ever.
    response.writeHead(200, { "content-type": TYPES[path.extname(name)] ?? "application/octet-stream", "content-length": info.size, "cache-control": "public, max-age=31536000, immutable" });
    createReadStream(target).pipe(response);
  }

  async function record(event: Event): Promise<void> {
    if (event.kind === "view") await releases.view(event.app, event.version, event.session, event.failed);
    else if (event.kind === "exposure") await db.query("INSERT INTO exposures (experiment, unit, variant) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING", [event.experiment, event.unit, event.variant]);
    else await db.query("INSERT INTO goals (goal, unit) VALUES ($1, $2) ON CONFLICT DO NOTHING", [event.goal, event.unit]);
  }

  return async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
    const [, area, kind, ...rest] = new URL(request.url ?? "/", "http://control").pathname.split("/");
    if (request.method === "GET") {
      if (area === "files") return file(response, [kind!, ...rest]);
      if (area !== "v1") return sendJson(response, 404, {});
      if (kind === "live") return sendJson(response, 200, { releases: releases.live(), experiments: EXPERIMENTS.map(({ id, share, variants }) => ({ id, share, variants })) });
      if (kind === "operations") return sendJson(response, 200, releases.operations());
      if (kind === "releases") return sendJson(response, 200, releases.overview());
      const experiment = kind === "experiments" && EXPERIMENTS.find((e) => e.id === rest[0]);
      return experiment ? sendJson(response, 200, await report(db, experiment)) : sendJson(response, 404, {});
    }
    if (area !== "v1" || !trusted(request)) return sendJson(response, 401, {});
    const body = JSON.parse(await readBody(request)) as unknown;
    if (kind === "events") {
      for (const event of body as Event[]) await record(event);
      return sendJson(response, 202, {});
    }
    if (kind === "releases") {
      const { app = "", version = "" } = body as { app?: string; version?: string };
      if (!NAME.test(app) || !VERSION.test(version)) return sendJson(response, 422, { error: "bad app or version" });
      const manifest = JSON.parse(await readFile(path.join(artifacts, app, version, "release.json"), "utf8")) as Manifest;
      return sendJson(response, 201, { status: await releases.publish(manifest) });
    }
    return sendJson(response, 404, {});
  };
}
