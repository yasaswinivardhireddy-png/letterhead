# Runbook

Every alert links to its section. All of them start with the same question: **what do merchants notice right now?** The dashboard
"Are merchants able to manage their settings?" answers it.

Error messages show a reference. It is the trace id: search for it in Jaeger, or in the logs of all services as `traceId`.

## Pages fail

*More than 0.1% of settings pages answer with an error.*

1. Which service? In a failing trace, the last span that started is usually the one to blame. Mostly it is `graph`.
2. `graph` answers but pages fail: did a micro-frontend go live in the last hour? `GET control:4102/v1/releases`.
   A release at 100% is not rolled back automatically. Publish the previous version again under a new number.
3. `graph` does not answer: is the database reachable (`/readyz`)? Were there migrations?
4. After five failures in a row the shell stops calling `graph` for 5 seconds. Pages failing in waves are a result of this,
   not a separate problem.

## Pages slow

*More than 1% of pages take longer than half a second.*

1. Compare `render profile` with its child spans. Long children: the API or the database. Long parent: the micro-frontend.
2. All pages slow: check CPU and event loop lag (`nodejs_eventloop_lag_p99_seconds`) of the shell, then add instances.

## Saves fail

*More than 0.1% of valid changes fail.* Rejected input and conflicts do not count, so these are our mistakes.

1. Logs of `graph` with `level=error`. The merchant's input is not in there, and does not have to be.
2. Tell support: trying again is safe, nothing is applied twice.

## Slow for users

*More than 10% of page views take over 2.5 seconds, measured in browsers.*

1. Server fast, users slow: new release with more JavaScript? CI prints sizes and has budgets, compare the last runs.
2. One region or browser only: network or a browser update. Nothing to roll back.

## Releases fail

*More than 0.5% of sessions do not get a stable micro-frontend in working order.*

1. Is `/mf/...` reachable? Do browsers refuse files (`integrity` in the console)? Then a proxy or cache changes them.
2. Merchants can still read their settings meanwhile, and a reload is enough once it is fixed.

## Release rolled back

*Nobody has to hurry.* The stable release is live, affected users got it at once.

1. `GET control:4102/v1/releases` shows how many sessions failed. Find them in the browser logs by version.
2. Reproduce it with the same version locally, fix it, publish a new version. A version number cannot be used twice.

## Risk service unavailable

*Changes are saved but wait for people.* Tell the review team that more is coming. When the service is back, new changes go
through again by themselves; the ones already waiting need a decision.
