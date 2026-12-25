/**
 * GraphQL Code Generator plugin. The browser gets the SHA-256 of each operation instead of its text, and the API runs
 * nothing else. Nobody can send a query that was not reviewed, and requests stay small.
 */
import { createHash } from "node:crypto";
import { type DocumentNode, type FragmentDefinitionNode, Kind, type OperationDefinitionNode, print, visit } from "graphql";

export function persisted(documents: DocumentNode[]): { name: string; kind: string; id: string; text: string }[] {
  const definitions = documents.flatMap((document) => document.definitions);
  const fragments = new Map(definitions.filter((d): d is FragmentDefinitionNode => d.kind === Kind.FRAGMENT_DEFINITION).map((d) => [d.name.value, d]));
  return definitions.filter((d): d is OperationDefinitionNode => d.kind === Kind.OPERATION_DEFINITION).map((operation) => {
    const used = new Map<string, FragmentDefinitionNode>();
    const collect = (node: OperationDefinitionNode | FragmentDefinitionNode) => {
      visit(node, { FragmentSpread(spread) {
        const fragment = fragments.get(spread.name.value);
        if (!fragment) throw new Error(`unknown fragment ${spread.name.value}`);
        if (!used.has(spread.name.value)) { used.set(spread.name.value, fragment); collect(fragment); }
      } });
    };
    collect(operation);
    const text = [operation, ...used.values()].map((node) => print(node)).join("\n");
    return { name: operation.name!.value, kind: operation.operation, id: createHash("sha256").update(text).digest("hex"), text };
  });
}

export const plugin = (_schema: unknown, documents: { document?: DocumentNode }[]): string =>
  persisted(documents.flatMap((d) => (d.document ? [d.document] : []))).map(({ name, kind, id }) => {
    const type = name + (kind === "query" ? "Query" : "Mutation");
    return `export const ${name} = { name: "${name}", kind: "${kind}", id: "${id}" } as { name: string; kind: "query" | "mutation"; id: string; types?: (v: ${type}Variables) => ${type} };`;
  }).join("\n");
