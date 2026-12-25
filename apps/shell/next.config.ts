import type { NextConfig } from "next";

export default {
  reactStrictMode: true,
  poweredByHeader: false,
  compress: true,
  // One copy for the pages and for server.ts, so all metrics end up in the same registry.
  serverExternalPackages: ["prom-client", "@opentelemetry/api"],
  // `npm run check` covers the whole repository, including this app.
  typescript: { ignoreBuildErrors: true },
} satisfies NextConfig;
