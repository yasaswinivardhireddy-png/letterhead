/** Writes the operations of the shell to where the API reads them. Micro-frontends bring theirs with each release. */
import { readFile, writeFile } from "node:fs/promises";
import { parse } from "graphql";
import { persisted } from "./persisted-operations.ts";

const operations = persisted([parse(await readFile("apps/shell/operations.graphql", "utf8"))]);
await writeFile("apps/graph/operations.json", `${JSON.stringify(Object.fromEntries(operations.map(({ id, text }) => [id, text])), null, 2)}\n`);
