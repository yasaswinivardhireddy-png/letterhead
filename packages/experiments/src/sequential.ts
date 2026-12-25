/**
 * A/B test analysis that stays valid when people look at the results every day.
 *
 * A classical test promises 5% false alarms for ONE look at a sample size fixed in advance. Checking until something
 * turns significant breaks that promise. The confidence sequence used here holds at all sample sizes at once:
 * Waudby-Smith, Arbour, Sinha, Kennedy, Ramdas: "Time-uniform central limit theory and asymptotic confidence
 * sequences" (Annals of Statistics, 2024).
 */
export interface Arm { users: number; conversions: number }
export interface Analysis {
  /** Conversion rate of the treatment minus that of the control. */
  difference: number;
  interval: [number, number];
  /** Stays valid at every look. Below `alpha` exactly when the interval excludes 0. */
  p: number;
  verdict: "too early" | "no evidence yet" | "treatment is better" | "treatment is worse";
  /** False when the arms are not close to 50:50. Then something is broken and the result means nothing. */
  balanced: boolean;
}

/** The interval rests on the central limit theorem, which needs some conversions, and some failures, in both arms. */
export const MIN_PER_ARM = 50;

export function analyse(control: Arm, treatment: Arm, options: { alpha?: number; plannedUsers?: number } = {}): Analysis {
  const { alpha = 0.05, plannedUsers = 20_000 } = options;
  const balanced = sampleRatioP(control.users, treatment.users) >= 0.001;
  const difference = rate(treatment) - rate(control);
  if ([control, treatment].some((arm) => Math.min(arm.conversions, arm.users - arm.conversions) < MIN_PER_ARM)) {
    return { difference, interval: [-1, 1], p: 1, verdict: "too early", balanced };
  }
  const variance = [control, treatment].reduce((sum, arm) => sum + (rate(arm) * (1 - rate(arm))) / arm.users, 0);
  const users = control.users + treatment.users;
  // Any `tuning` is valid. This one makes the interval narrowest around the planned sample size.
  const tuning = (users * (-2 * Math.log(alpha) + Math.log(-2 * Math.log(alpha) + 1))) / plannedUsers;
  const spread = (2 * variance * (tuning + 1)) / tuning;
  const width = Math.sqrt(spread * Math.log(Math.sqrt(tuning + 1) / alpha));
  const p = Math.min(1, Math.sqrt(tuning + 1) * Math.exp(-(difference ** 2) / spread));
  const verdict = p >= alpha ? "no evidence yet" : difference > 0 ? "treatment is better" : "treatment is worse";
  return { difference, interval: [difference - width, difference + width], p, verdict, balanced };
}

const rate = (arm: Arm): number => (arm.users ? arm.conversions / arm.users : 0);

/** Chi-square test that both arms got half of the users. */
export function sampleRatioP(a: number, b: number): number {
  return a + b ? 2 * upperTail(Math.abs(a - b) / Math.sqrt(a + b)) : 1;
}

/** P(Z > z) for a standard normal Z and z >= 0 (Abramowitz and Stegun 26.2.17, error below 7.5e-8). */
export function upperTail(z: number): number {
  const t = 1 / (1 + 0.2316419 * z);
  const poly = t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return (Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI)) * poly;
}
