import { defineConfig } from "vitest/config";
export default defineConfig({ test: { include: ["packages/*/test/**/*.test.ts?(x)", "apps/*/test/**/*.test.ts?(x)", "scripts/test/**/*.test.ts"], testTimeout: 20_000, hookTimeout: 60_000 } });
