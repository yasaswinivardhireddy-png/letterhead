import type { AsyncLocalStorage } from "node:async_hooks";
import type { ServerResponse } from "node:http";

/** Pages that can only show an error must not count as a success, neither for monitoring nor for caches. */
export function answerWith(status: number): void {
  const response = (globalThis as { letterheadResponses?: AsyncLocalStorage<ServerResponse> }).letterheadResponses?.getStore();
  if (response && !response.headersSent) response.statusCode = status;
}
