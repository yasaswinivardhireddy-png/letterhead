# Design: merchant profile and settings

**Status:** implemented. **Scope:** the pages where merchants manage their business profile, payouts and see past changes.

## Goals

Merchants open these pages rarely, and when they do it matters: a wrong bank account means no money, a wrong legal name
means trouble with an authority. Several teams change these pages, for countries with different rules. So:

1. **A change is applied exactly as the merchant meant it, once.** Not twice after a retry, not over a colleague's edit.
2. **Teams release on their own**, and a broken release does not become the merchant's problem.
3. **Everybody can use it**: with a keyboard, a screen reader, an old phone, in their language.
4. **We know before merchants tell us** when any of this stops being true.

Not goals: sign-in (belongs to the identity team, a list of demo users stands in for it), paying out money, a design tool.

## Overview

```text
 browser ──────► shell (Next.js) ───────► graph (Node.js, GraphQL) ───► PostgreSQL
    │              │  renders pages            │                         (encrypted fields, audit trail,
    │              │  session, security        └──► risk service          row-level security)
    │              ▼
    └────────── control (Node.js) ── releases of micro-frontends, rollouts, experiments
 loads            ▲
 micro-frontends  └── what happened in browsers: failures, speed, goals
```

| Part | Owns |
|---|---|
| [`apps/shell`](../apps/shell) | Frame, session, languages, security headers. Renders micro-frontends and recovers when one fails |
| [`apps/profile`](../apps/profile), [`apps/payouts`](../apps/payouts) | One page each, with their texts and GraphQL operations. Released separately |
| [`apps/graph`](../apps/graph) | All rules about settings: validation, roles, step-up, conflicts, audit trail |
| [`apps/control`](../apps/control) | Which release is live for whom, and what experiments found |
| [`packages/sdk`](../packages/sdk) | The contract between shell and micro-frontends, and the flow every change goes through |
| [`packages/kit`](../packages/kit) | Accessible form components |
| [`packages/core`](../packages/core) | Rules per country. The same code runs in the browser and in the API |

## A change, step by step

1. The browser checks the input with the rules of the merchant's country and creates a **key** for this change.
2. The API answers with one of five results: `Saved`, `Rejected`, `Conflict`, `StepUpRequired`, `NotAllowed`. They are part
   of the schema, so a client that forgets one does not compile.
3. Sensitive changes (legal name, tax number, bank account) need a code from the authenticator app from the last 10 minutes,
   and an opinion of the risk service. **If the risk service does not answer, the change is saved but waits for a person.**
4. The change, its line in the audit trail and the new version are written in one transaction. The key is the primary key
   of the audit trail: a retry finds its own line and gets the first answer again.
5. After a change of account payouts pause for 24 hours. This limits the damage if someone took over the login.

## What happens when something breaks

| Failure | What the merchant notices | How we know |
|---|---|---|
| A new micro-frontend does not load or crashes | The stable one takes over, with everything typed so far | The release is rolled back, a ticket is opened |
| No micro-frontend loads | Settings stay readable, editing is off, with an explanation | `releases-work` burns its budget |
| The API is down | An error page (status 503) with a reference. Input in open pages is kept | `pages-work`, `saves-work` |
| The answer to a save gets lost | "Try again" works, and does not apply the change twice | |
| The release register is down | Nothing. Shell servers keep the last answer and all files in memory | Log |
| The risk service is down or slow | "We check this first" instead of "saved" | Ticket after 10 minutes |
| Two people edit at once | A choice: see the new version, or continue with mine | |

Each row has a test in [`e2e/4-failures.spec.ts`](../e2e/4-failures.spec.ts) or [`e2e/1-journeys.spec.ts`](../e2e/1-journeys.spec.ts).

## Rollout

A new micro-frontend version goes to 5%, 25%, 50% and then 100% of sessions. Moving on needs evidence that less than 1% of
sessions fail; going back needs evidence that it is worse than the stable version. Nobody has to watch
([ADR 5](adr/0005-rollouts-decide-themselves.md)). Database changes are additive, so the previous version of the API keeps
working: expand first, release, contract later. Changes of the contract between shell and micro-frontends get a new number,
and the shell supports both until the old one is gone.

## Speed

The budgets are in [`bench/budgets.json`](../bench/budgets.json), and CI fails if a page misses one. What keeps the pages below them:

- Micro-frontends arrive as finished HTML ([ADR 2](adr/0002-render-micro-frontends-on-the-server.md)), and hydrate in a
  transition, so the page reacts to input meanwhile.
- React and the federation runtime exist once, in the shell. This made the entry file of a micro-frontend shrink from 34 to 14 kB.
- Formatting messages takes 0.9 kB, not 15 ([ADR 8](adr/0008-own-message-formatter.md)).

These are laboratory values. What counts is the objective `fast-for-users`: browsers report how long the main content took, and
at least 90% of visits should see it within 2.5 seconds.

## Security

- **Browser:** scripts run only with the page's nonce, no `unsafe-inline` or `unsafe-eval`. Every micro-frontend file is
  checked against its published hash, by the browser and by the server.
- **Session:** encrypted cookie, `HttpOnly`, `Secure`, `SameSite=Lax`, `__Host-`. Requests from other sites are refused.
- **API:** runs registered operations only ([ADR 3](adr/0003-only-registered-operations.md)). Roles come from the database at
  every change, not from the session.
- **Data:** tax and bank numbers are encrypted with a key per merchant ([ADR 7](adr/0007-sensitive-data.md)), never leave the
  API again except for the last four characters, and are never logged.
- **Authenticator codes:** work once, and five wrong ones lock the user for 15 minutes.

## Known limits

- `control` runs as one instance. Two would each count only part of the evidence for a rollout. The fix is to decide in the
  database; until then a restart costs a second of evidence, and pages do not depend on it.
- The files of micro-frontends come from the shell. In production they belong on a CDN.
- Country rules are illustrations, not legal advice. The UK account number check needs a table that is not public domain.
- German, Hindi and Arabic texts were not reviewed by native speakers.
- Automated accessibility checks find only part of the problems. No test with users of assistive technology took place.
