import { describe, expect, it } from "vitest";
import { type Experiment, analyse, assign, hash, newRollout, observe, payout, position, sampleRatioP } from "../src/index.ts";
import { abTest, classicalP, randomness, rollout } from "../src/simulate.ts";

const units = Array.from({ length: 20_000 }, (_, n) => `user-${n}`);
const share = (hits: number) => hits / units.length;

describe("assignment", () => {
  const experiment: Experiment = { id: "inline-validation", share: 0.4, variants: ["on-submit", "on-blur"] };

  it("uses MurmurHash3 (published test vectors)", () => {
    expect([hash(""), hash("test"), hash("Hello, world!"), hash("The quick brown fox jumps over the lazy dog")])
      .toEqual([0, 0xba6bd213, 0xc0363e43, 0x2e4ff723]);
  });

  it("enrols the right share, split in half", () => {
    const enrolled = units.map((u) => assign(experiment, u)).filter((a) => a.enrolled);
    expect(share(enrolled.length)).toBeCloseTo(0.4, 1);
    expect(enrolled.filter((a) => a.variant === "on-blur").length / enrolled.length).toBeCloseTo(0.5, 1);
  });

  it("moves nobody to the other variant when more users are enrolled", () => {
    for (const unit of units) {
      const before = assign(experiment, unit);
      const after = assign({ ...experiment, share: 0.9 }, unit);
      if (before.enrolled) expect(after).toEqual(before);
    }
  });

  it("is independent between experiments", () => {
    const both = units.filter((u) => position("a:variant", u) < 0.5 && position("b:variant", u) < 0.5);
    expect(share(both.length)).toBeCloseTo(0.25, 1);
  });
});

describe("A/B analysis", () => {
  it("does not speak too early, and notices broken assignment", () => {
    expect(analyse({ users: 100, conversions: 1 }, { users: 100, conversions: 30 }).verdict).toBe("too early");
    expect(analyse({ users: 5000, conversions: 500 }, { users: 5600, conversions: 560 }).balanced).toBe(false);
    expect(sampleRatioP(5000, 5100)).toBeCloseTo(0.3197, 3);
  });

  it("gives a p-value below 5% exactly when the interval excludes zero", () => {
    for (let conversions = 900; conversions <= 1300; conversions += 5) {
      const { p, interval } = analyse({ users: 10_000, conversions: 1000 }, { users: 10_000, conversions });
      expect(p < 0.05).toBe(interval[0] > 0 || interval[1] < 0);
    }
  });

  it("keeps its 5% promise under constant peeking, where the classical test breaks it", () => {
    const random = randomness(1);
    const runs = Array.from({ length: 400 }, () => abTest(random, 0.1, 0.1, 10_000, 100));
    expect(runs.filter((r) => r.classical).length / 400).toBeGreaterThan(0.2);
    expect(runs.filter((r) => r.stoppedAt).length / 400).toBeLessThan(0.05);
    expect(classicalP({ users: 1000, conversions: 100 }, { users: 1000, conversions: 130 })).toBeCloseTo(0.0355, 3);
  });
});

describe("rollout decisions", () => {
  const choose = (n: number, k: number): number => (k === 0 ? 1 : (choose(n, k - 1) * (n - k + 1)) / k);

  it("never bets with an advantage: expected payout is at most 1 whenever the canary is no worse (exact)", () => {
    for (const usual of [0.0005, 0.004, 0.05, 0.3]) {
      for (const factor of [3, 10, 50, 1000]) {
        const worse = (usual * factor) / (1 - usual + usual * factor);
        for (const stable of [0.0001, 0.002, 0.02, 0.2, 0.7]) {
          for (const canary of [stable, stable / 2, 0]) {
            let expected = 0;
            for (let failures = 0; failures <= 10; failures++) {
              const chance = choose(10, failures) * stable ** failures * (1 - stable) ** (10 - failures);
              expected += chance * (canary * payout(usual, worse, failures, true) + (1 - canary) * payout(usual, worse, failures, false));
            }
            expect(expected).toBeLessThanOrEqual(1 + 1e-9);
          }
        }
      }
    }
  });

  it("rolls back a broken release at once and lets a good one through", () => {
    const random = randomness(2);
    const broken = Array.from({ length: 200 }, () => rollout(random, 0.001, 1, 0.05, 1000));
    expect(broken.every((r) => r.decision === "roll back" && r.views <= 5)).toBe(true);
    const good = Array.from({ length: 200 }, () => rollout(random, 0.001, 0.001, 0.05, 3000));
    expect(good.filter((r) => r.decision === "advance").length).toBeGreaterThan(190);
  });

  it("does not blame the canary when both releases fail, for example because the network is down", () => {
    const state = newRollout();
    for (let i = 0; i < 400; i++) expect(observe(state, i % 20 ? "stable" : "canary", true)).not.toBe("roll back");
  });
});
