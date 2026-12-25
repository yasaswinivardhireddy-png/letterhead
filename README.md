# Letterhead

[![CI](https://github.com/yasaswinivardhireddy-png/letterhead/actions/workflows/ci.yml/badge.svg)](https://github.com/yasaswinivardhireddy-png/letterhead/actions/workflows/ci.yml)

Settings for merchants: legal name, address, tax number, bank account. Small pages with high stakes. A wrong account number means
no money, several teams change the pages, and they have to work in every country, language and browser.

Letterhead shows how to build that. A **Next.js** shell renders independently released **micro-frontends** on the server, a
**Node.js GraphQL API** guards the data, and a release register **rolls back bad releases by itself**.

| ![Business profile of an Indian merchant](docs/images/profile.png) | ![The same page in Arabic, right to left, dark](docs/images/profile-ar-dark.png) |
|---|---|

## What happens when…

| | |
|---|---|
| …a team releases a broken page? | Users who get it see the stable version instead, with everything they typed. The release is rolled back by itself |
| …the answer to "Save" gets lost? | Trying again returns the first answer. The change is applied once |
| …two people edit at the same time? | The second one is told, and chooses between both versions. Nothing is overwritten silently |
| …someone steals a session and changes the bank account? | They need a code from the authenticator app, a risk service is asked, and payouts pause for 24 hours |
| …the risk service is down? | The change is saved, but waits for a person |
| …the API is down? | An error page with a reference. Open pages keep what was typed |

Every row has a browser test in [`e2e`](e2e).

## How it works

```mermaid
flowchart LR
  B[Browser] --> S["Shell<br>Next.js"]
  S -- registered operations --> G["API<br>Node.js, GraphQL"]
  G --> D[("PostgreSQL<br>encrypted fields, audit trail")]
  G --> R[Risk service]
  S -- which release for whom? --> C["Release register<br>rollouts, experiments"]
  B -. failures, speed, goals .-> C
```

- [Design](docs/design.md): goals, how a change travels, what happens when something breaks, security, known limits
- [Decision records](docs/adr): eight decisions with their alternatives and what they cost
- [Runbook](docs/runbook.md): what to do for each alert. The five service level objectives behind them are code
  ([`ops/slo.ts`](ops/slo.ts)), which generates the alerts and the Grafana dashboard

## Results

Page speed and load were measured by [CI](https://github.com/yasaswinivardhireddy-png/letterhead/actions/workflows/ci.yml) on GitHub's machines. Every
run shows them in its summary, and fails if a page misses a [budget](bench/budgets.json).

| Question | Answer | Measured with |
|---|---|---|
| How fast are the pages on a mid-range phone with slow 4G (simulated)? | Main content after 0.8 seconds, blocked for 67 ms at most, nothing moves. Lighthouse: 100 for performance, accessibility and best practices, on all three pages tested | [`bench/web.ts`](bench/web.ts) |
| What does it bring to render micro-frontends on the server? | The form is visible after 0.3 seconds instead of 2.1 | [`bench/web.ts --compare`](bench/web.ts) |
| How long do answers take under load? | At 30 pages per second, 95% within 21 ms. At 60 API calls per second, 95% within 11 ms. None failed | [`bench/load.ts`](bench/load.ts) |
| A release that cannot load goes live while 30 sessions arrive per second. Who notices? | Nobody lost the page. In 11 drills, 37 of 2,574 sessions got it and saw the stable version instead. Rolled back after 2.6 seconds (median), 4.8 at most | [`bench/drill.ts`](bench/drill.ts) |
| How often is a healthy release rolled back by mistake? | In 0.1% of 5,000 simulated rollouts | [`simulate.ts`](packages/experiments/src/simulate.ts) |
| How often does an A/B test announce a winner between two identical versions, if someone looks 200 times? | In 1.7% of 5,000 simulated tests. The usual test: 31.6% | [`simulate.ts`](packages/experiments/src/simulate.ts) |

## Run it

```sh
docker compose -f ops/compose.yaml up --build --wait
```

Open <http://localhost:4100> and sign in as anyone. Sensitive changes ask for a code from an authenticator app. This prints one:

```sh
docker compose -f ops/compose.yaml exec graph node apps/graph/src/demo.ts in-owner
```

Grafana runs on port 3000, Jaeger (traces) on 16686, Prometheus on 9090.

Without containers you need Node.js 22 and PostgreSQL, prepared with [`ops/postgres-init.sql`](ops/postgres-init.sql):

```sh
export DATABASE_URL=postgresql://letterhead:letterhead@localhost/letterhead
export TEST_DATABASE_URL=postgresql://letterhead:letterhead@localhost/letterhead_test
npm ci && npm run build
npm start                                             # http://localhost:4100
npm test                                              # rules, API, encryption, rollouts, statistics
npx playwright install chromium && npm run e2e        # journeys, accessibility, security, failures
```

## Working with AI agents

[`.github/skills/add-country`](.github/skills/add-country/SKILL.md) is a workflow for coding agents, with a script that checks the
result. In a trial, an agent got the task "Add France" and nothing else:

- It changed only the places the skill allows, and noticed that the tax authority's own example has wrong check digits.
- It claimed that all valid French VAT numbers pass its rule. Checked again in the review: all 4,867,453 do.
- It also wrote that nobody knows how keys with letters are made, and checked those numbers only partly. The review found a
  formula. All 120,359 such numbers in the official list follow it, and it is in use now.
- It listed what the skill did not say, above all the order of releases. The skill now does.

## Limits

This is a demonstration, not a product. Sign-in is a list of demo users, and the risk service is a simulator. Country rules are
illustrations, not legal advice. Texts in German, Hindi and Arabic were not reviewed by native speakers. Accessibility was tested
with tools and the keyboard, not with people who depend on it. More in the [design](docs/design.md#known-limits).

## License

[MIT](LICENSE)
