# Architecture Decision Records

Architecture Decision Records (ADRs) capture the significant, hard-to-reverse design decisions
of the Personal Usage Monitor, together with the context and consequences behind each choice.
Each record is numbered and append-only: superseded records stay in place so the decision
history remains auditable.

## Index

| ADR                                                         | Decision                                                  | One-line summary                                                                                                                            |
| ----------------------------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| [0001](0001-normalize-token-usage.md)                       | Normalize token usage into mutually exclusive categories  | Normalize every usage record into uncached input, cache-read, cache-write, and output; keep missing categories unknown, never zero.         |
| [0002](0002-store-response-level-usage-events.md)           | Store response-level usage events                         | Keep one metadata-only event per model response and derive all totals from it, instead of storing pre-aggregated numbers.                   |
| [0003](0003-use-electron-for-the-desktop-shell.md)          | Use Electron for the desktop shell                        | Ship the Windows desktop monitor on Electron to reuse the Node.js/TypeScript toolchain without adding a Rust toolchain.                     |
| [0004](0004-project-usage-into-a-local-sqlite-database.md)  | Project usage into a local SQLite database                | Project source records read-only into a disposable local SQLite database with idempotent, fingerprint-driven ingestion.                     |
| [0005](0005-distinguish-projects-from-workspaces.md)        | Distinguish Projects from Workspaces                      | Attribute usage to a logical Project grouped by Git identity, while each working directory stays a separate Workspace.                      |
| [0006](0006-price-usage-at-event-time.md)                   | Price usage at event time                                 | Price each event with the catalog entry effective when it occurred, so historical costs never change silently.                              |
| [0007](0007-separate-observed-and-canonical-models.md)      | Separate observed and canonical model identities          | Preserve provider-reported model identifiers verbatim and map them to canonical models only through explicit versioned aliases.             |
| [0008](0008-retain-imported-usage-after-source-deletion.md) | Retain imported usage after source deletion               | Keep imported events after a client prunes its sources; only an explicit in-monitor deletion removes archived usage.                        |
| [0009](0009-observe-deepseek-harness.md)                    | Add DeepSeek Harness as an observed Agent Client          | Ingest DSH `session.jsonl.zstd` logs incrementally, one event per `assistant/message`, with complete-frame decoding.                        |
| [0010](0010-accept-user-registered-agent-sources.md)        | Accept user-registered agent sources                      | Register any local JSONL agent via `+ Add agent` with Zod-validated, allowlisted-metadata-only ingestion and length-bound client checks.    |
| [0011](0011-release-guardrails.md)                          | Gate releases on version match, smoke test, and checksums | Publish unsigned Windows builds only when tag matches `package.json`, the packaged UI passes a smoke test, and SHA-256 sums ship alongside. |
| [0012](0012-edge-docked-floating-widget.md)                 | Yield the desktop to an edge-docked floating widget       | Dock an always-on-top strip to a display edge, yield to fullscreen via a supervised watcher, and persist preferences atomically.            |
| [0013](0013-render-time-localization.md)                    | Localize the interface at render time over verbatim data  | Keep stored data language-neutral, translate presentation through a type-checked copy table, and localize stored diagnostics on render.     |

## Writing a new record

1. Copy the most recent ADR as a template and number it `NNNN-kebab-case-title.md`, one number
   higher than the current maximum.
2. Describe the context, the decision, and its consequences in plain prose.
3. Do not edit an accepted record to change its decision; write a new ADR that supersedes it and
   mention the supersession in both records.
