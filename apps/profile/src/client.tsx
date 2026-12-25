import { drill } from "@letterhead/sdk";
import { clientModule } from "@letterhead/sdk/client";
import { App } from "./App.tsx";

drill("load");
export const { contract, mount } = clientModule(App);
