# 5. Rollouts decide themselves

## Context

A new release first goes to few users. Usually a person then watches graphs for an hour and decides by feeling. With small
numbers that goes wrong in both directions: one unlucky session looks like 20% errors, and a real problem hides in noise.

## Options

- **Fixed thresholds** ("roll back above 2% errors"): with 10 sessions, one failure is already 10%.
- **A statistical test after a fixed number of sessions:** correct, but blind until then. Looking earlier breaks its promise.
- **Sequential tests:** may be checked after every single session, and stay correct.

## Decision

Two sequential tests based on e-values ([`rollout.ts`](../../packages/experiments/src/rollout.ts)). The release goes **back**
on evidence that it fails more often than the stable one, and **on** to the next step on evidence that fewer than 1% of
sessions fail. That limit comes from the objective `releases-work`. Until one of them is certain, it waits.

Sessions count, not page views, and only the first result of each. Ten failures in one broken browser are one observation.

## Consequences

Simulated 5,000 times with 5% of sessions on the new release ([`simulate.ts`](../../packages/experiments/src/simulate.ts)):

| The new release | goes back | goes on | after this many sessions with it (median) |
|---|---|---|---|
| always fails | 100% | 0% | 2 |
| fails in 10% of sessions | 100% | 0% | 29 |
| fails in 3% of sessions | 100% | 0% | 110 |
| is just above the limit (1.01%) | 97.8% | 2.2% | 452 |
| is as good as the stable one | 0.1% | 99.9% | 595 |

- A release on a page with few visitors stays at 5% for long. That is honest: there is no evidence yet.
- Failures of the network hit both versions alike and do not cause a rollback.
- Only crashes and loading failures count. A release that works but confuses people is a question for an experiment.
