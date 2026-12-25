# 6. A/B tests that can be watched

## Context

People look at running experiments, and stop them when the result looks good. A classical significance test allows one look,
at a sample size chosen in advance.

## Options

- **Classical test and discipline.** Rarely survives reality. If two identical versions are compared and someone
  looks 200 times, the test announces a winner in **31.6%** of cases instead of 5% (5,000 simulated experiments).
- **Group sequential designs** (a few planned looks): valid and slightly faster, but the dates must be fixed in advance.
- **Bayesian analysis:** often presented as immune to this. It is not, if a threshold is used to stop.
- **Confidence sequences:** intervals that hold at every moment.

## Decision

Confidence sequences ([`sequential.ts`](../../packages/experiments/src/sequential.ts)), plus a check that both groups have the
expected size. Assignment is a hash, so it needs no storage, happens on the server and causes no flicker. People count from
the moment they first see something that differs, and only goals after that count.

## Consequences

- With the same 200 looks at two identical versions, confidence sequences are wrong in 1.7% of cases.
- The price is sample size. With 20,000 users, an improvement from 10% to 12% is found in 95.8% of cases, usually after 7,900
  users. From 10% to 11% it is found in only 34.8%. For small effects, plan more users or use the classical test with one look.
- The method relies on large numbers. Below 50 conversions and 50 non-conversions per group it refuses to judge.
- Experiments are defined in code, so starting one goes through review.
