# 4. Results are data, changes have keys, settings have versions

## Context

Saving can go wrong in ways that are nobody's fault: a colleague was faster, the connection broke after the server had
finished, the code from the authenticator app is too old. GraphQL's `errors` array has no types for these.

## Decision

- Every mutation returns a union of all planned results. `errors` only means "we did not plan for this", counts against the
  objective `saves-work`, and carries a reference for support.
- The client creates a key per change and repeats it when trying again. The key is the primary key of the audit trail, so
  "exactly once" and "completely recorded" are the same constraint.
- The client sends the version it was looking at. If it is outdated, the user sees the new one and decides.

## Alternatives

*Last write wins* silently loses the work of one person. *Locking* a form while someone edits needs timeouts and leaves
people locked out. *Merging field by field* sounds helpful, but a changed bank and an unchanged holder do not belong together.

## Consequences

Retries are safe everywhere, also automatic ones. We still do not retry changes automatically: after an error people want to
know, and pressing the button again is cheap.
