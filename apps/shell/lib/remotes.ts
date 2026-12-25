/** Chooses, loads and renders micro-frontends on the server. */
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import vm from "node:vm";
import { assign, position } from "@letterhead/experiments";
import type { Locale } from "@letterhead/i18n";
import { log, reason, span } from "@letterhead/node";
import { CONTRACT, RequestFailed, type RemoteProps, type ServerModule } from "@letterhead/sdk/contract";
import { type Manifest, askGraph, liveReleases, sendEvents } from "./backend";
import { type Session, pseudonym } from "./session";

const modules = new Map<string, Promise<ServerModule>>();
const nodeRequire = createRequire(`${process.cwd()}/`);

/** Runs the server part of a release after checking that it is exactly what was published. */
function load(manifest: Manifest): Promise<ServerModule> {
  const id = `${manifest.app}@${manifest.version}`;
  let loading = modules.get(id);
  if (!loading) {
    loading = (async () => {
      const response = await fetch(`${process.env.CONTROL_URL}/files/${manifest.app}/${manifest.version}/${manifest.server}`, { signal: AbortSignal.timeout(3000) });
      if (!response.ok) throw new Error(`${id}: HTTP ${response.status}`);
      const code = Buffer.from(await response.arrayBuffer());
      if (`sha384-${createHash("sha384").update(code).digest("base64")}` !== manifest.integrity[manifest.server]) throw new Error(`${id}: the file is not the one that was published`);
      const module = { exports: {} as ServerModule };
      vm.compileFunction(code.toString("utf8"), ["exports", "require", "module"], { filename: `${id}.cjs` })(module.exports, nodeRequire, module);
      if (module.exports.contract !== CONTRACT) throw new Error(`${id}: contract ${module.exports.contract} is not supported`);
      return module.exports;
    })();
    modules.set(id, loading);
    loading.catch(() => modules.delete(id));
    if (modules.size > 20) modules.delete(modules.keys().next().value!);
  }
  return loading;
}

export interface Rendered { html: string; props: RemoteProps; release: Manifest; fallback: Manifest | null }

export async function renderRemote(app: string, session: Session, locale: Locale): Promise<Rendered> {
  const { releases, experiments } = await liveReleases();
  const live = releases[app];
  if (!live) throw new Error(`no release of ${app}`);
  const { stable, canary } = live;
  // The same session always lands on the same side, and stays there when the share grows.
  const early = canary && position(`${app}@${canary.manifest.version}`, session.sid) < canary.share ? canary.manifest : null;
  const variants = Object.fromEntries(experiments.map((e) => [e.id, assign(e, pseudonym(session.userId)).variant]));

  const render = (release: Manifest, fallback: Manifest | null): Promise<Rendered> => span(`render ${app}`, { "letterhead.release": release.version }, async () => {
    const remote = await load(release);
    const props = { locale, messages: remote.messages(locale), experiments: variants, data: await remote.load((operation, input) => askGraph(session, operation, input)) };
    // REMOTE_SSR=off only exists to measure what rendering on the server is worth, see docs/performance.md.
    return { html: process.env.REMOTE_SSR === "off" ? "" : remote.render(props), props, release, fallback };
  });
  if (!early) return render(stable, null);
  try {
    return await render(early, stable);
  } catch (error) {
    // The API being down says nothing about the release.
    if (error instanceof RequestFailed) throw error;
    log("error", "new release failed on the server, using the stable one", { app, version: early.version, reason: reason(error) });
    sendEvents([{ kind: "view", app, version: early.version, session: pseudonym(session.sid), failed: true }]);
    return render(stable, null);
  }
}
