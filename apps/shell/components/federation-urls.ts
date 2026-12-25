import type { Manifest } from "../lib/backend";

export type BrowserRelease = Pick<Manifest, "app" | "version" | "entry" | "css" | "integrity">;
export const fileUrl = ({ app, version }: Pick<Manifest, "app" | "version">, file: string): string => `/mf/${app}/${version}/${file}`;
