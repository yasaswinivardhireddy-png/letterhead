# 1. Micro-frontends with Module Federation

## Context

Profile, payouts and future settings belong to different teams. In one application they would share a release train: a
problem in payouts blocks a fix in the profile, and every release risks everything.

## Options

| | Independent releases | Shared React | Cost |
|---|---|---|---|
| One Next.js application | no | yes | none |
| Next.js multi-zones (one app per path) | yes | no, each zone loads its own framework | a full page load and about 130 kB per zone |
| Iframes | yes | no | focus, height, history and screen readers all need extra work |
| Native `import()` with an import map | yes | yes | smallest, but version negotiation and fallbacks are ours to write |
| **Module Federation** | yes | yes | about 21 kB runtime in the shell, 14 kB per micro-frontend |

## Decision

Module Federation, with React and the federation runtime shared by the shell. Everything else (components, texts, rules) is
bundled with each micro-frontend, so upgrading it needs nobody's permission. Styles apply only inside their own part of the
page (`@scope`), and names of globals contain the version, so two versions can be on one page during a fallback.

## Consequences

- Sharing the runtime instead of bundling it cut each entry file from 34 to 14 kB (gzip).
- Components exist twice if two micro-frontends are open. Pages show one at a time, so today this costs nothing.
- React has to be upgraded by all together. The shared range is `^19.0.0`.
- For two pages and one team this would be too much. It pays off with the number of teams, not of pages.
