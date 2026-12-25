"use client";
import type { RemoteProps } from "@letterhead/sdk/contract";
import { useEffect, useRef, useState } from "react";
import { report, whenLeaving } from "./events";
import { loadRelease } from "./federation";
import { type BrowserRelease, fileUrl } from "./federation-urls";
import { host } from "./host";

/** After this time without a crash, a release counts as working. */
const SETTLED_MS = 10_000;

/**
 * Shows the HTML that the server rendered and brings it to life. If the release fails to load, or crashes later, the
 * stable one takes over. If that fails too, the settings stay readable and the user is told that editing does not work.
 */
export function Remote({ html, props, release, fallback, unavailable }: {
  html: string; props: RemoteProps; release: BrowserRelease; fallback: BrowserRelease | null; unavailable: { title: string; text: string };
}) {
  const container = useRef<HTMLDivElement>(null);
  const [broken, setBroken] = useState(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a page shows exactly one release, chosen by the server
  useEffect(() => {
    const element = container.current!;
    let unmount = () => {};
    let gone = false;

    async function start(current: BrowserRelease, next: BrowserRelease | null, hydrate: boolean): Promise<void> {
      let settled = false;
      const finish = (failed: boolean) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        stopWaiting();
        report({ kind: "view", app: current.app, version: current.version, failed }, { now: true });
      };
      const fail = (error: unknown) => {
        console.error(`${current.app}@${current.version} failed`, error);
        finish(true);
        if (gone) return;
        // React does not allow removing a root while it is rendering.
        setTimeout(() => {
          unmount();
          if (next) void start(next, null, false);
          else { if (!element.childElementCount) element.innerHTML = html; element.inert = true; setBroken(true); }
        });
      };
      const timer = setTimeout(() => finish(false), SETTLED_MS);
      const stopWaiting = whenLeaving(() => finish(false));
      try {
        if (!hydrate) await addStyles(current);
        const module = await loadRelease(current);
        if (gone) return;
        unmount = module.mount(element, props, host, { hydrate, onCrash: fail });
        element.dataset.release = current.version;
      } catch (error) {
        fail(error);
      }
    }
    void start(release, fallback, html !== "");
    return () => { gone = true; setTimeout(() => unmount()); };
  }, []);
  return (
    <>
      {broken && <div role="alert" className="k-notice" data-tone="bad"><p><strong>{unavailable.title}</strong></p><p>{unavailable.text}</p></div>}
      {/* biome-ignore lint/security/noDangerouslySetInnerHtml: rendered by our own React on the server, which escapes all values */}
      <div ref={container} data-app={release.app} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: html }} />
    </>
  );
}

function addStyles(release: BrowserRelease): Promise<void> {
  const href = fileUrl(release, release.css);
  if (document.querySelector(`link[href="${href}"]`)) return Promise.resolve();
  return new Promise((resolve) => {
    const link = Object.assign(document.createElement("link"), { rel: "stylesheet", href, integrity: release.integrity[release.css] ?? "", onload: () => resolve(), onerror: () => resolve() });
    document.head.append(link);
  });
}
