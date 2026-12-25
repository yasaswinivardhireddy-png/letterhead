import { Breaker, fetchJson, log, reason, traceHeaders } from "@letterhead/node";
import { Counter } from "prom-client";

export type RiskAnswer = "allow" | "review";
export type AssessRisk = (change: { merchantId: string; userId: string; action: string; fields: string[] }) => Promise<RiskAnswer>;

const calls = new Counter({ name: "risk_calls_total", help: "Questions to the risk service", labelNames: ["outcome"] });

/**
 * If the risk service does not answer, the change is saved but waits for a person. Approving it unseen would be unsafe,
 * and refusing it would make our settings only as available as somebody else's service.
 */
export function riskClient(url: string): AssessRisk {
  const breaker = new Breaker({ name: "risk", timeoutMs: 800, onOutcome: (outcome) => calls.inc({ outcome }) });
  return async (change) => {
    try {
      const { decision } = await breaker.run((signal) => fetchJson<{ decision: string }>(`${url}/assess`, {
        method: "POST", signal, headers: { "content-type": "application/json", ...traceHeaders() }, body: JSON.stringify(change) }));
      return decision === "allow" ? "allow" : "review";
    } catch (error) {
      log("warn", "risk service unavailable, change goes to review", { reason: reason(error) });
      return "review";
    }
  };
}
