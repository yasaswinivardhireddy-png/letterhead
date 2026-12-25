# 3. The API runs registered GraphQL operations only

## Context

GraphQL lets clients ask for anything. For a private API with known clients that is mostly risk: expensive queries, and
fields nobody expected to be read.

## Options

Limits on depth and cost (guesses that are either too strict or too loose), automatic persisted queries (save bandwidth, but
still accept everything), or an allow list.

## Decision

An allow list. At build time each operation is replaced by its SHA-256, and the texts are part of the release. The API
knows the operations of all releases that a browser may still have open, including retired ones that were rolled back.

## Consequences

- No query reaches production that was not reviewed. Limits on depth are unnecessary.
- The browser carries 64 characters per operation instead of its text.
- Trying things out needs a development setup; there is no playground in production.
- An operation can only be removed from the schema when no release uses it. `GET /v1/operations` shows which exist.
