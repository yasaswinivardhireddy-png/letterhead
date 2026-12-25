# 2. Micro-frontends are rendered on the server, each in its own React root

## Context

Micro-frontends usually render in the browser only. On a slow phone that means a page with a spinner, then a form.

## Options

1. **Browser only.** Simple. The form appears after framework, runtime and micro-frontend have loaded one after the other.
2. **As components in the shell's React tree.** One tree, but the server would need the micro-frontend at build time, or both
   would have to share a React instance on the server as well. A crash reaches the shell.
3. **Separate server bundle and separate root.** Each release contains `server.cjs`, which loads its data and returns HTML.
   The shell inserts the HTML, and the browser part hydrates it.

## Decision

Option 3. The shell loads `server.cjs` over HTTP, compares it with the published hash and keeps it in memory. It runs in the
shell's process: this is our own reviewed code, and a separate process would cost a network round trip per page.

## Consequences

- The form is readable as soon as the HTML arrives: after 0.3 seconds instead of 2.2 on a mid-range phone with slow 4G,
  simulated ([`bench/web.ts --compare`](../../bench/web.ts), measured in CI).
- A crash in a micro-frontend cannot take down the frame, and the HTML stays readable if no JavaScript works at all.
- Server and browser must render the same. The tests fail on any hydration warning, in all four languages.
- An endless loop in a micro-frontend would block a shell process. Reviews and the 5% stage are the protection against that.
