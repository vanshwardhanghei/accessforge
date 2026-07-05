# Audit log design note

## What this demo does

`lib/audit.js` appends one entry per request to an in-memory array:
`{ id, timestamp, request, proposal, engineVerdict, humanDecision, decidedAt }`.
It best-effort mirrors that array to `data/audit-log.json` on disk so entries
survive a local `next dev` restart. That's the whole implementation — no
database, no auth on the read/write endpoints, no integrity guarantees.

On the live Vercel deploy, the filesystem is ephemeral and often read-only in
production, so the disk mirror silently no-ops there. Only the in-memory
list survives, and only for the lifetime of that serverless instance (a cold
start clears it). The UI banner and this note say so; nothing implies the
demo's audit trail is durable.

## What a real deployment would need

**Immutability.** Today, `updateDecision()` mutates the entry in place to
attach a human decision. A production audit log must be append-only at the
storage layer, not just by convention in application code — every state
transition (drafted → engine verdict → human decision) should be its own
immutable record with a foreign key back to the request, so no code path can
silently rewrite history. This typically means an insert-only table (or an
event log / ledger pattern) with database-level revoke of UPDATE and DELETE
grants for the application's own service account.

**Retention.** Access-control audit trails are exactly the kind of record a
SOC 2 / ISO 27001 / SOX audit asks for, typically with multi-year retention
requirements. A real system needs an explicit retention policy, a
documented deletion/export process for when retention expires, and
storage that's cheap enough to keep it (e.g. cold storage tiers for records
past an active window) — not a JSON file that grows forever.

**SIEM export.** Security teams don't watch a bespoke UI; they watch a SIEM.
A real deployment would stream every audit event (drafted, blocked,
approved, rejected) to whatever the org already uses (Splunk, Datadog, an
S3 bucket a SIEM ingests from) via a structured format, so a dangerous
grant attempt shows up in the same alerting pipeline as every other
security-relevant event, not in an isolated tool nobody else monitors.

**Tamper-evidence.** Beyond immutability at the storage layer, a mature
implementation would hash-chain entries (each entry's hash includes the
previous entry's hash) so a compromised database can't quietly rewrite
history without the chain breaking — the same principle certificate
transparency logs and some blockchain-adjacent audit designs use, without
needing a blockchain.

**Access control on the log itself.** Right now `/api/audit` is an
unauthenticated GET. A real audit log needs its own read permissions
(security reviewers, not the people whose access it's logging), separate
from whatever authorizes drafting or approving a request.

None of this is built here — it's out of scope for a one-day pattern demo —
but naming it precisely is the point: a system that logs decisions is not
the same thing as an audit-grade log, and claiming otherwise would be the
kind of overclaim this project's whole thesis argues against.
