/** Loads micro-frontends with Module Federation. React and the federation runtime are shared, everything else is theirs. */
import { CONTRACT, type ClientModule } from "@letterhead/sdk/contract";
import { createInstance } from "@module-federation/runtime";
import * as runtimeCore from "@module-federation/runtime-core";
import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import * as ReactDOM from "react-dom";
import * as ReactDOMClient from "react-dom/client";
import { type BrowserRelease, fileUrl } from "./federation-urls";

let instance: ReturnType<typeof createInstance> | undefined;
const integrity = new Map<string, string>();

function federation(): ReturnType<typeof createInstance> {
  if (instance) return instance;
  (globalThis as { _FEDERATION_RUNTIME_CORE?: unknown })._FEDERATION_RUNTIME_CORE = runtimeCore;
  const share = (lib: unknown) => ({ version: React.version.split("-")[0]!, lib: () => lib, shareConfig: { singleton: true, requiredVersion: "^19.0.0" as const } });
  instance = createInstance({
    name: "shell", remotes: [],
    shared: { react: share(React), "react-dom": share(ReactDOM), "react-dom/client": share(ReactDOMClient), "react/jsx-runtime": share(jsxRuntime) },
    plugins: [{
      name: "integrity",
      // The browser refuses to run a file that is not exactly what was published.
      createScript({ url }) {
        const expected = integrity.get(new URL(url, location.href).pathname);
        if (!expected) return undefined;
        const script = Object.assign(document.createElement("script"), { src: url, async: true, crossOrigin: "anonymous", integrity: expected });
        return { script, timeout: 10_000 };
      },
    }],
  });
  return instance;
}

export async function loadRelease(release: BrowserRelease): Promise<ClientModule> {
  // Two versions of one micro-frontend can be on the page at once, during a fallback. So the version is part of the name.
  const name = `${release.app}_${release.version.replace(/\W/g, "_")}`;
  const entry = fileUrl(release, release.entry);
  integrity.set(entry, release.integrity[release.entry] ?? "");
  federation().registerRemotes([{ name, entry: new URL(entry, location.href).href }]);
  const module = await federation().loadRemote<ClientModule>(`${name}/client`);
  if (module?.contract !== CONTRACT) throw new Error(`${name} does not fit this shell`);
  return module;
}
