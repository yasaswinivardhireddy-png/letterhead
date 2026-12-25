# 6. A/B tests that can be watched

## Context

People look at running experiments, and stop them when the result looks good. A classical significance test allows one look,
at a sample size chosen in advance.

## Options

- **Classical test and discipline.** {{PEEKING}}
- **Group sequential designs** (a few planned looks): valid and slightly faster, but the dates must be fixed in advance.
- **Bayesian analysis:** often presented as immune to this. It is not, if a threshold is used to stop.
- **Confidence sequences:** intervals that hold at every moment.

## Decision

Confidence sequences ([`sequential.ts`](../../packages/experiments/src/sequential.ts)), plus a check that both groups have the
expected size. Assignment is a hash, so it needs no storage, happens on the server and causes no flicker. People count from
the moment they first see something that differs, and only goals after that count.

## Consequences

- The price of looking at any time is sample size: {{POWER}}
- The method relies on large numbers. Below 50 conversions and 50 non-conversions per group it refuses to judge.
- Experiments are defined in code, so starting one goes through review.
