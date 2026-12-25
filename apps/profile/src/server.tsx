import { serverModule } from "@letterhead/sdk/server";
import ar from "../messages/ar.json" with { type: "json" };
import de from "../messages/de.json" with { type: "json" };
import en from "../messages/en.json" with { type: "json" };
import hi from "../messages/hi.json" with { type: "json" };
import { App } from "./App.tsx";
import { ProfileSettings } from "./generated.ts";

export const { contract, load, messages, render } = serverModule({ App, query: ProfileSettings, messages: { ar, de, en, hi } });
