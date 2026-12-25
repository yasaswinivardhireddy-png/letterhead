FROM node:22-slim AS build
WORKDIR /app
COPY . .
RUN npm ci && npm run build && npm prune --omit=dev && rm -rf apps/shell/.next/cache

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 ARTIFACTS=/app/artifacts
COPY --from=build --chown=node:node /app /app
USER node
# One image for all services. Node runs TypeScript directly, so nothing but the browser code was built.
CMD ["node", "apps/shell/server.ts"]
