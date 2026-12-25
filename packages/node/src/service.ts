/** What every HTTP service needs: metrics on a separate port, health checks, tracing and a clean shutdown. */
import { type IncomingMessage, type RequestListener, type Server, type ServerResponse, createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { resourceFromAttributes } from "@opentelemetry/resources";
import { BatchSpanProcessor, NodeTracerProvider } from "@opentelemetry/sdk-trace-node";
import { Histogram, collectDefaultMetrics, register } from "prom-client";
import { log, reason, span } from "./telemetry.ts";

let tracing: NodeTracerProvider | undefined;

/** Traces go to OTEL_EXPORTER_OTLP_ENDPOINT. Without it, trace ids are still created and logged. */
function startTelemetry(serviceName: string): void {
  tracing = new NodeTracerProvider({ resource: resourceFromAttributes({ "service.name": serviceName }),
    spanProcessors: process.env.OTEL_EXPORTER_OTLP_ENDPOINT ? [new BatchSpanProcessor(new OTLPTraceExporter())] : [] });
  tracing.register();
}
const stopTelemetry = async (): Promise<void> => tracing?.shutdown();

const requests = new Histogram({ name: "http_request_seconds", help: "Time until the response was sent", labelNames: ["service", "route", "status"],
  buckets: [0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10] });

export interface ServiceOptions {
  name: string;
  port: number;
  /** 0: do not serve metrics. */
  metricsPort: number;
  handle: (request: IncomingMessage, response: ServerResponse) => Promise<void> | void;
  /** Turns a path into one of a few route names. Raw paths as labels would create a time series for every visitor. */
  route: (path: string) => string;
  ready: () => Promise<unknown>;
  close?: () => Promise<unknown>;
}

export async function startService({ name, port, metricsPort, handle, route, ready, close }: ServiceOptions): Promise<{ port: number; stop: () => Promise<void> }> {
  startTelemetry(name);
  const server = createServer((request, response) => {
    const path = new URL(request.url ?? "/", "http://localhost").pathname;
    if (path === "/healthz") return void response.end("ok");
    if (path === "/readyz") return void ready().then(() => response.end("ok"), (error) => { response.statusCode = 503; response.end(reason(error)); });
    const label = route(path);
    const done = requests.startTimer({ service: name, route: label });
    response.once("close", () => done({ status: response.writableFinished ? response.statusCode : 499 }));
    void span(`${request.method} ${label}`, { "http.request.method": request.method ?? "", "http.route": label }, async () => {
      try {
        await handle(request, response);
      } catch (error) {
        const status = error instanceof TooLarge ? 413 : error instanceof SyntaxError ? 400 : 500;
        log(status === 500 ? "error" : "warn", "request failed", { route: label, reason: reason(error) });
        if (!response.headersSent) response.writeHead(status).end();
        else response.destroy();
      }
    }, request.headers);
  });
  const metrics = metricsPort ? createServer(((_, response) => { void register.metrics().then((text) => response.setHeader("content-type", register.contentType).end(text)); }) as RequestListener) : null;
  if (metrics) { collectDefaultMetrics(); await listen(metrics, metricsPort); }
  await listen(server, port);
  log("info", `${name} is listening`, { port });

  let stopping: Promise<void> | undefined;
  const shutDown = async () => {
    log("info", `${name} is stopping`);
    const drained = new Promise((resolve) => server.close(resolve));
    server.closeIdleConnections();
    await Promise.race([drained, new Promise((resolve) => setTimeout(resolve, 10_000).unref())]);
    server.closeAllConnections();
    metrics?.close();
    await close?.();
    await stopTelemetry();
  };
  const stop = () => {
    stopping ??= shutDown();
    return stopping;
  };
  for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, () => void stop().then(() => process.exit(0)));
  return { port: (server.address() as AddressInfo).port, stop };
}

const listen = (server: Server, port: number): Promise<void> => new Promise((resolve, reject) => server.once("error", reject).listen(port, resolve));

export class TooLarge extends Error {}

export async function readBody(request: IncomingMessage, limit = 64 * 1024): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > limit) throw new TooLarge(`body is larger than ${limit} bytes`);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

export function sendJson(response: ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" }).end(JSON.stringify(body));
}
