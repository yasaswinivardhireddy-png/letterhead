/** Types for the API and for every operation. `npm run generate` writes them; CI fails if they are out of date. */
import type { CodegenConfig } from "@graphql-codegen/cli";

const scalars = { DateTime: "string" };
export default {
  schema: "apps/graph/schema.graphql",
  generates: {
    "apps/graph/src/generated.ts": {
      plugins: ["typescript", "typescript-resolvers"],
      config: { scalars, enumsAsTypes: true, useTypeImports: true, contextType: "./server.ts#Context", mappers: { Settings: "./settings.ts#SettingsRows" } },
    },
    ...Object.fromEntries(["profile", "payouts", "shell"].map((app) => [
      `apps/${app}/${app === "shell" ? "" : "src/"}generated.ts`,
      { documents: `apps/${app}/**/*.graphql`, plugins: ["typescript-operations", "./scripts/persisted-operations.ts"],
        config: { scalars, enumsAsTypes: true, skipTypename: false, onlyOperationTypes: true } },
    ])),
  },
} satisfies CodegenConfig;
