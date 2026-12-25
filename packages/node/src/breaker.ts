/** Calls to other services: always with a deadline, and not at all while the other side is known to be down. */
export class Unavailable extends Error {}

export interface BreakerOptions {
  name: string;
  timeoutMs: number;
  /** Failures in a row before calls stop. */
  threshold?: number;
  /** After this time one call is let through to see whether the service is back. */
  retryAfterMs?: number;
  onOutcome?: (outcome: "ok" | "failed" | "skipped") => void;
}

export class Breaker {
  readonly #options: Required<BreakerOptions>;
  #failures = 0;
  #openUntil = 0;

  constructor(options: BreakerOptions) {
    this.#options = { threshold: 5, retryAfterMs: 5000, onOutcome: () => {}, ...options };
  }

  async run<T>(call: (signal: AbortSignal) => Promise<T>): Promise<T> {
    const { name, timeoutMs, threshold, retryAfterMs, onOutcome } = this.#options;
    if (Date.now() < this.#openUntil) {
      onOutcome("skipped");
      throw new Unavailable(`${name}: not called, it failed ${this.#failures} times in a row`);
    }
    // While this call tests the service, the others keep waiting.
    if (this.#openUntil) this.#openUntil = Date.now() + retryAfterMs;
    try {
      const result = await call(AbortSignal.timeout(timeoutMs));
      this.#failures = this.#openUntil = 0;
      onOutcome("ok");
      return result;
    } catch (error) {
      if (++this.#failures >= threshold) this.#openUntil = Date.now() + retryAfterMs;
      onOutcome("failed");
      throw new Unavailable(`${name}: ${error instanceof Error ? error.message : error}`, { cause: error });
    }
  }
}

export async function fetchJson<T>(url: string, init: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return (await response.json()) as T;
}
