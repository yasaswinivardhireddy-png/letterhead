import { type ComponentType, startTransition } from "react";
import { type Root, createRoot, hydrateRoot } from "react-dom/client";
import { CONTRACT, type ClientModule } from "./contract.ts";
import { RemoteRoot } from "./root.tsx";

declare const __APP__: string;

export function clientModule(App: ComponentType<{ data: never }>): ClientModule {
  return {
    contract: CONTRACT,
    mount(element, props, host, { hydrate, onCrash }) {
      const options = { identifierPrefix: `${__APP__}-`, onUncaughtError: onCrash };
      const tree = <RemoteRoot App={App as ComponentType<{ data: unknown }>} props={props} host={host} />;
      let root: Root | undefined;
      // As a transition React works in short slices, so a slow phone still reacts while the page comes to life.
      startTransition(() => {
        root = hydrate ? hydrateRoot(element, tree, options) : createRoot(element, options);
        if (!hydrate) root.render(tree);
      });
      return () => root?.unmount();
    },
  };
}
