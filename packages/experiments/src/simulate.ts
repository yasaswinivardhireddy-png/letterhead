/**
 * Checks the promises of both methods with simulated traffic, where the truth is known.
 * Usage: node src/simulate.ts [runs] [--json file]
 */
import { writeFileSync } from "node:fs";
import { newRollout, observe } from "./rollout.ts";
import { type Arm, MIN_PER_ARM, analyse, upperTail } from "./sequential.ts";

/** mulberry32: small, fast, and the same numbers on every machine. */
export function randomness(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** Runs one A/B test, looking at the result after every `every` users. */
export function abTest(random: () => number, control: number, treatment: number, users: number, every: number) {
  const arms: [Arm, Arm] = [{ users: 0, conversions: 0 }, { users: 0, conversions: 0 }];
  let classical = false;
  let stoppedAt = 0;
  for (let user = 1; user <= users && !(classical && stoppedAt); user++) {
    const side = random() < 0.5 ? 0 : 1;
    arms[side].users++;
    if (random() < (side ? treatment : control)) arms[side].conversions++;
    if (user % every || arms.some((arm) => Math.min(arm.conversions, arm.users - arm.conversions) < MIN_PER_ARM)) continue;
    classical ||= classicalP(...arms) < 0.05;
    if (!stoppedAt && analyse(...arms, { plannedUsers: users }).p < 0.05) stoppedAt = user;
  }
  return { classical, stoppedAt };
}

/** The usual two-proportion z-test. */
export function classicalP(a: Arm, b: Arm): number {
  const pooled = (a.conversions + b.conversions) / (a.users + b.users);
  const error = Math.sqrt(pooled * (1 - pooled) * (1 / a.users + 1 / b.users));
  return 2 * upperTail(Math.abs(a.conversions / a.users - b.conversions / b.users) / error);
}

/** Runs one stage of a rollout until a decision or `maxViews` page views of the canary. */
export function rollout(random: () => number, stable: number, canary: number, share: number, maxViews: number) {
  const state = newRollout();
  while (state.canary.views < maxViews) {
    const side = random() < share ? "canary" : "stable";
    const decision = observe(state, side, random() < (side === "canary" ? canary : stable));
    if (decision !== "wait") return { decision, views: state.canary.views };
  }
  return { decision: "wait" as const, views: maxViews };
}

const median = (values: number[]): number => values.sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? Number.NaN;
const quantile = (values: number[], q: number): number => values.sort((a, b) => a - b)[Math.floor(values.length * q)] ?? Number.NaN;
const percent = (part: number, whole: number): number => Math.round((1000 * part) / whole) / 10;

if (import.meta.main) {
  const runs = Number(process.argv[2] ?? 5000);
  const random = randomness(20261225);
  const users = 20_000;
  const ab = [["no effect", 0.1, 0.1], ["+1 point", 0.1, 0.11], ["+2 points", 0.1, 0.12]].map(([name, control, treatment]) => {
    const results = Array.from({ length: runs }, () => abTest(random, Number(control), Number(treatment), users, 100));
    const stopped = results.filter((r) => r.stoppedAt).map((r) => r.stoppedAt);
    return { scenario: name, classicalSignificantPct: percent(results.filter((r) => r.classical).length, runs),
      sequentialSignificantPct: percent(stopped.length, runs), medianUsersWhenStopped: stopped.length ? median(stopped) : null };
  });
  const rollouts = [["as good as stable", 0.001, 0.001], ["as good as stable, both noisy", 0.004, 0.004], ["just above the limit", 0.001, 0.0101],
    ["fails in 3% of views", 0.001, 0.03], ["fails in 10% of views", 0.001, 0.1], ["always fails", 0.001, 1]].map(([name, stable, canary]) => {
    const results = Array.from({ length: runs }, () => rollout(random, Number(stable), Number(canary), 0.05, 5000));
    const back = results.filter((r) => r.decision === "roll back").map((r) => r.views);
    const on = results.filter((r) => r.decision === "advance").map((r) => r.views);
    return { scenario: name, rolledBackPct: percent(back.length, runs), advancedPct: percent(on.length, runs),
      medianViewsToRollBack: back.length ? median(back) : null, p95ViewsToRollBack: back.length ? quantile(back, 0.95) : null,
      medianViewsToAdvance: on.length ? median(on) : null };
  });
  const result = { runs, abTests: { users, looks: users / 100, baseline: 0.1, results: ab }, rollouts: { canaryShare: 0.05, results: rollouts } };
  console.table(ab);
  console.table(rollouts);
  const file = process.argv.indexOf("--json");
  if (file > 0) writeFileSync(process.argv[file + 1]!, `${JSON.stringify(result, null, 2)}\n`);
}
