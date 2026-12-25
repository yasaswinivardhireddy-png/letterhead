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

{{ROLLOUT}}

- A release on a page with few visitors stays at 5% for long. That is honest: there is no evidence yet.
- Failures of the network hit both versions alike and do not cause a rollback.
- Only crashes and loading failures count. A release that works but confuses people is a question for an experiment.
