import type { Locale, Messages } from "@letterhead/i18n";
import type { ComponentType } from "react";
import { renderToString } from "react-dom/server";
import ar from "../messages/ar.json" with { type: "json" };
import de from "../messages/de.json" with { type: "json" };
import en from "../messages/en.json" with { type: "json" };
import hi from "../messages/hi.json" with { type: "json" };
import { CONTRACT, type Host, type Operation, type ServerModule } from "./contract.ts";
import { RemoteRoot } from "./root.tsx";

declare const __APP__: string;
const common: Record<Locale, Messages> = { ar, de, en, hi, "en-XA": en };

export function serverModule<Data>({ App, query, messages }: {
  App: ComponentType<{ data: Data }>; query: Operation<Record<string, never>, Data>; messages: Record<string, Messages>;
}): ServerModule {
  return {
    contract: CONTRACT,
    load: (graph) => graph(query, {}),
    messages: (locale) => ({ ...common[locale], ...messages[locale === "en-XA" ? "en" : locale] }),
    render: (props) => renderToString(<RemoteRoot App={App as ComponentType<{ data: unknown }>} props={props} host={onServer} />, { identifierPrefix: `${__APP__}-` }),
  };
}

const never = (): never => { throw new Error("only available in the browser"); };
const onServer: Host = { graph: never, verifyCode: never, expose: never, goal: never, draft: () => ({}) };
