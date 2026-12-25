/**
 * Decides after every page view whether a new release goes on, waits, or is rolled back.
 *
 * Errors are rare and early samples are tiny, so formulas that assume a normal distribution are wrong here. Instead,
 * both questions are answered with e-values: bets against a hypothesis that make no money on average if it is true.
 * Capital of 100 therefore happens with probability below 1/100, however often one looks (Ville's inequality).
 *
 *   roll back   bets against "the canary fails at most as often as the stable release". One canary view is compared
 *               with a group of stable views (Turner, Ly, Grünwald: "Generic E-variables for exact sequential
 *               k-sample tests", 2024).
 *   advance     bets against "the canary fails in at least `limit` of the views", where `limit` comes from the SLO.
 */
export interface Policy {
  /** Highest acceptable share of failed page views. */
  limit: number;
  /** Chance of rolling back a release that is as good as the stable one. */
  falseRollback: number;
  /** Chance of advancing a release that fails more often than `limit`. */
  falseAdvance: number;
}
export const POLICY: Policy = { limit: 0.01, falseRollback: 0.01, falseAdvance: 0.05 };
export type Decision = "wait" | "advance" | "roll back";

/** Stable views compared with each canary view. */
const GROUP = 10;
/** How much worse the canary might be. Spreading the bet finds small problems late and large ones at once. */
const ODDS = [3, 10, 50, 1000];

export interface RolloutState {
  stable: { views: number; failures: number };
  canary: { views: number; failures: number };
  waiting: { stable: number[]; canary: number[] };
  worse: number[];
  fine: number;
}
export const newRollout = (): RolloutState => ({
  stable: { views: 0, failures: 0 }, canary: { views: 0, failures: 0 },
  waiting: { stable: [], canary: [] }, worse: ODDS.map(() => 1 / ODDS.length), fine: 1,
});

export function observe(state: RolloutState, release: "stable" | "canary", failed: boolean, policy: Policy = POLICY): Decision {
  const { waiting } = state;
  if (release === "canary" || waiting.stable.length < GROUP) waiting[release].push(Number(failed));
  if (release === "canary") {
    // Betting on half the limit wins slowly when all goes well and loses quickly when it does not.
    const guess = policy.limit / 2;
    state.fine *= failed ? guess / policy.limit : (1 - guess) / (1 - policy.limit);
    count(state.canary, failed);
  }
  while (waiting.canary.length && waiting.stable.length === GROUP) {
    const failures = waiting.stable.reduce((sum, x) => sum + x, 0);
    const failedCanary = waiting.canary.shift() === 1;
    waiting.stable.length = 0;
    // Only what was seen before this group may influence the bet on it.
    const usual = (state.stable.failures + 0.5) / (state.stable.views + 250);
    state.worse = state.worse.map((capital, i) => capital * payout(usual, fromOdds(usual, ODDS[i]!), failures, failedCanary));
    state.stable.views += GROUP;
    state.stable.failures += failures;
  }
  if (state.worse.reduce((sum, x) => sum + x, 0) >= 1 / policy.falseRollback) return "roll back";
  return state.fine >= 1 / policy.falseAdvance ? "advance" : "wait";
}

const count = (side: { views: number; failures: number }, failed: boolean): void => { side.views++; side.failures += Number(failed); };
const fromOdds = (p: number, factor: number): number => (p * factor) / (1 - p + p * factor);

/** Likelihood of the group if the canary fails with rate `worse`, divided by the likelihood if all fail alike. */
export function payout(usual: number, worse: number, failures: number, failedCanary: boolean): number {
  const alike = (GROUP * usual + worse) / (GROUP + 1);
  return ((failedCanary ? worse / alike : (1 - worse) / (1 - alike))
    * (usual / alike) ** failures * ((1 - usual) / (1 - alike)) ** (GROUP - failures));
}
