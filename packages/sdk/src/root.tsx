import { type I18n, createI18n } from "@letterhead/i18n";
import { type ComponentType, createContext, useContext, useMemo } from "react";
import type common from "../messages/en.json";
import type { Host, RemoteProps } from "./contract.ts";

export type CommonKey = keyof typeof common;
interface Shared { i18n: I18n; host: Host; experiments: Record<string, string> }
const SharedContext = createContext<Shared | null>(null);

export function RemoteRoot({ App, props, host }: { App: ComponentType<{ data: unknown }>; props: RemoteProps; host: Host }) {
  const shared = useMemo(() => ({ i18n: createI18n(props.locale, props.messages), host, experiments: props.experiments }), [props, host]);
  return <SharedContext.Provider value={shared}><App data={props.data} /></SharedContext.Provider>;
}

function useShared(): Shared {
  const shared = useContext(SharedContext);
  if (!shared) throw new Error("used outside of a micro-frontend");
  return shared;
}
export const useHost = (): Host => useShared().host;
/** `K` are the message ids of the micro-frontend itself. The common ones are always there. */
export const useI18n = <K extends string = never>(): I18n<K | CommonKey> => useShared().i18n as unknown as I18n<K | CommonKey>;
export const useVariant = (experiment: string): string | undefined => useShared().experiments[experiment];
