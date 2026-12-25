import { SpanStatusCode, context, propagation, trace } from "@opentelemetry/api";

type Attributes = Record<string, string | number | boolean>;

export async function span<T>(name: string, attributes: Attributes, work: () => Promise<T>, headers?: Record<string, unknown>): Promise<T> {
  const parent = headers ? propagation.extract(context.active(), headers) : context.active();
  return trace.getTracer("letterhead").startActiveSpan(name, { attributes }, parent, async (current) => {
    try {
      return await work();
    } catch (error) {
      current.setStatus({ code: SpanStatusCode.ERROR, message: error instanceof Error ? error.message : String(error) });
      throw error;
    } finally {
      current.end();
    }
  });
}

/** Shown to users as a reference in error messages, so support can find exactly this request. */
export const traceId = (): string => trace.getActiveSpan()?.spanContext().traceId ?? "";

export function traceHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
  propagation.inject(context.active(), headers);
  return headers;
}

/** One JSON object per line. Callers pick each field by hand; request bodies and settings are never logged. */
export function log(level: "info" | "warn" | "error", message: string, fields: Attributes = {}): void {
  process.stdout.write(`${JSON.stringify({ time: new Date().toISOString(), level, message, traceId: traceId() || undefined, ...fields })}\n`);
}
export const reason = (error: unknown): string => (error instanceof Error ? error.message : String(error));
