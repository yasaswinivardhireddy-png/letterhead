/**
 * Builds one micro-frontend into artifacts/<name>/<version>/:
 *   remoteEntry.js + chunks   for the browser, loaded through Module Federation; React comes from the shell
 *   server.cjs                for Node: loads the data and renders the same component to HTML
 *   style.<hash>.css          only applies inside this micro-frontend
 *   release.json              what the shell and the API need to know, including a hash of every file
 *
 * Usage: node scripts/build-remote.ts <name> <version> [out folder]
 * LETTERHEAD_BREAK=load|render|typing builds a broken release for tests and drills.
 */
import { createHash } from "node:crypto";
import { readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { ModuleFederationPlugin } from "@module-federation/enhanced/rspack";
import { type Configuration, rspack } from "@rspack/core";
import { build } from "esbuild";
import { parse } from "graphql";
import { persisted } from "./persisted-operations.ts";

const [name, version, outRoot = "artifacts"] = process.argv.slice(2);
if (!name || !version) throw new Error("usage: build-remote.ts <name> <version> [out folder]");
const context = path.resolve("apps", name);
const out = path.resolve(outRoot, name, version);
// Two versions can be on the page at once, so everything global has the version in its name.
const container = `${name}_${version.replace(/\W/g, "_")}`;
const constants = { __APP__: JSON.stringify(name), __VERSION__: JSON.stringify(version), __BREAK__: JSON.stringify(process.env.LETTERHEAD_BREAK ?? "") };

const fromShell = { singleton: true, import: false as const, requiredVersion: "^19.0.0" };
const config: Configuration = {
  mode: "production",
  target: ["web", "es2022"],
  context,
  entry: {},
  output: { path: out, publicPath: "auto", uniqueName: `letterhead_${container}`, crossOriginLoading: "anonymous", clean: true,
    filename: "[name].[contenthash:10].js", chunkFilename: "[name].[contenthash:10].js" },
  resolve: { extensions: [".tsx", ".ts", ".js"] },
  module: { rules: [
    { test: /\.tsx?$/, loader: "builtin:swc-loader", type: "javascript/auto", options: { jsc: {
      target: "es2022", parser: { syntax: "typescript", tsx: true }, transform: { react: { runtime: "automatic" } } } } },
  ] },
  plugins: [
    new rspack.DefinePlugin(constants),
    // The entry file carries the hashes of the files it loads, and the shell knows the hash of the entry file.
    new rspack.SubresourceIntegrityPlugin({ hashFuncNames: ["sha384"] }),
    new ModuleFederationPlugin({
      name: container, filename: "remoteEntry.js", exposes: { "./client": { import: "./src/client.tsx", name: "client" } }, manifest: false, dts: false,
      shared: { react: fromShell, "react-dom": fromShell, "react-dom/client": fromShell, "react/jsx-runtime": fromShell },
      // The shell provides the federation runtime once, instead of every micro-frontend bringing its own.
      experiments: { externalRuntime: true, optimization: { disableSnapshot: true, target: "web" } },
    }),
  ],
  performance: false,
};
await new Promise<void>((resolve, reject) => rspack(config, (error, stats) => {
  if (error || stats?.hasErrors()) reject(error ?? new Error(stats?.toString({ all: false, errors: true })));
  else resolve();
}));

await build({ entryPoints: [path.join(context, "src/server.tsx")], outfile: path.join(out, "server.cjs"), bundle: true, platform: "node", format: "cjs",
  target: "node22", jsx: "automatic", minify: true, define: { "process.env.NODE_ENV": '"production"', ...constants } });

const styles = await build({ entryPoints: [path.join(context, "src/style.css")], bundle: true, write: false, minify: true });
const css = `@scope ([data-app="${name}"]) {${styles.outputFiles[0]!.text.trim()}}\n`;
const cssFile = `style.${createHash("sha256").update(css).digest("hex").slice(0, 10)}.css`;
await writeFile(path.join(out, cssFile), css);

const files = (await readdir(out)).filter((file) => /\.(c?js|css)$/.test(file));
const integrity = Object.fromEntries(await Promise.all(files.map(async (file) =>
  [file, `sha384-${createHash("sha384").update(await readFile(path.join(out, file))).digest("base64")}`])));
const operations = persisted([parse(await readFile(path.join(context, "src/operations.graphql"), "utf8"))]);
await writeFile(path.join(out, "release.json"), `${JSON.stringify({
  app: name, version, contract: 1, entry: "remoteEntry.js", css: cssFile, server: "server.cjs",
  preload: files.filter((file) => file.startsWith("client.")), integrity,
  operations: Object.fromEntries(operations.map(({ id, text }) => [id, text])),
}, null, 2)}\n`);
console.log(`built ${name}@${version}${process.env.LETTERHEAD_BREAK ? ` (broken on purpose: ${process.env.LETTERHEAD_BREAK})` : ""}`);
