# 7. Protecting tax and bank numbers

## Context

These numbers are worth stealing and hard to replace. The likely accidents are a copied database backup, a query without a
filter, a log line too many, and a login that somebody else took over.

## Decision

| Accident | Protection |
|---|---|
| Copied database | AES-256-GCM with a key per merchant, which is encrypted with a master key from outside the database |
| Values moved between rows | Each ciphertext is bound to its merchant and purpose, and unreadable elsewhere |
| Query without a filter | Row-level security in PostgreSQL. The API refuses to start with a role that would bypass it |
| Logs | Fields are picked by hand, request bodies are never logged |
| Browser, cache, support tools | The API returns the last four characters only. Unsaved numbers are not kept in drafts |
| Taken-over login | Authenticator code, opinion of the risk service, payouts pause for 24 hours |

## Alternatives

*Disk encryption* protects against stolen disks, not against any of the above. *One key for all* means re-encrypting
everything when it leaks. *A tokenization service* would be better at scale, because even the API would not see the numbers;
here it would be a second system to run for two columns.

## Consequences

- Replacing the master key re-encrypts one small value per merchant ([`rotate-keys.ts`](../../apps/graph/src/rotate-keys.ts)).
- Nobody can search by account number. If that is ever needed, it takes a separate keyed hash.
