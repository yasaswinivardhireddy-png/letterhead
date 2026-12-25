import { type Analysis, type Arm, type Experiment, analyse } from "@letterhead/experiments";
import type { Pool } from "pg";

export interface RunningExperiment extends Experiment {
  question: string;
  /** What a user does if the variant works. */
  goal: string;
}
/** Kept in code, so starting or changing an experiment goes through review like everything else. */
export const EXPERIMENTS: RunningExperiment[] = [{
  id: "validation-timing", question: "Do more people finish the profile form if a mistake is shown when they leave the field?",
  share: 1, variants: ["on-submit", "on-blur"], goal: "profile-saved",
}];

/** Counts the first exposure of each unit, and only goals that were reached after it. */
export async function report(db: Pool, experiment: RunningExperiment): Promise<{ experiment: string; question: string; arms: Record<string, Arm>; result: Analysis }> {
  const { rows } = await db.query(
    `SELECT e.variant, count(*)::int AS users, count(g.unit)::int AS conversions
     FROM exposures e LEFT JOIN goals g ON g.unit = e.unit AND g.goal = $2 AND g.at >= e.at WHERE e.experiment = $1 GROUP BY e.variant`, [experiment.id, experiment.goal]);
  const arm = (variant: string): Arm => { const { users = 0, conversions = 0 } = rows.find((r) => r.variant === variant) ?? {}; return { users, conversions }; };
  const [control, treatment] = experiment.variants;
  return { experiment: experiment.id, question: experiment.question, arms: { [control]: arm(control), [treatment]: arm(treatment) }, result: analyse(arm(control), arm(treatment)) };
}
