# Personal Usage Monitor — V1 Design

Status: agreed on 2026-08-04

## 1. Outcome

Build a Windows-first local desktop dashboard that explains one person's AI-agent Token usage across OpenCode, Pi Agent, Claude Code, Codex, and DeepSeek Harness. It imports existing local history, refreshes while open, and lets the user compare usage by time, Agent Client, Project, Workspace, model, and session.

The application is retrospective. It does not enforce budgets, allocate team spend, or claim that estimated API pricing is the user's actual bill.

## 2. V1 boundaries

### Included

- Read local usage records from OpenCode, Pi Agent, Claude Code, Codex, and DeepSeek Harness.
- Import all accessible history on first run and incrementally ingest changes afterward.
- Normalize response-level usage into comparable Token categories.
- Estimate event-time API-equivalent cost when an exact versioned price match exists.
- Retain imported metadata even after a source client prunes its session.
- Show time overview, attribution breakdowns, collector health, and session drill-down.
- Keep all application data on the local Windows account.

### Excluded

- ChatGPT web or desktop conversation usage.
- Cloud sync, accounts, teams, chargeback, quotas, blocking, or rate limiting.
- A resident tray process, Windows service, or monitoring while the window is closed.
- Provider-billing reconciliation in V1.
- Prompt, response, code, tool output, attachment, or credential collection.
- macOS and Linux release guarantees.

## 3. Confirmed local sources

The following stores exist on the target machine. Paths must be discovered from the current user profile at runtime rather than hard-coded to a username.

| Client           | Confirmed store                       | Relevant shape                                                                                                                                                                                | Collector note                                                                                                                                                 |
| ---------------- | ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| OpenCode         | `~/.local/share/opencode/opencode.db` | SQLite tables for messages, parts, sessions, projects, and workspaces; session rows expose input, output, reasoning, cache-read, cache-write, and cost totals                                 | Prefer validated response-level data from message/part records. Treat session totals as reconciliation data, not additional events.                            |
| Pi Agent         | `~/.pi/agent/sessions`                | JSON records expose provider, model, input, output, reasoning, cache read/write, and cost fields                                                                                              | Map provider-specific semantics; do not assume every provider uses Pi's fields identically.                                                                    |
| Claude Code      | `~/.claude/projects` and session data | JSON records expose input/output plus cache creation and cache read, model, working directory, session ID, and timestamp                                                                      | Cache-creation sub-breakdowns must not be added twice to their parent total.                                                                                   |
| Codex            | `~/.codex/sessions`                   | JSONL events expose `last_token_usage` and cumulative `total_token_usage`, including cached input and reasoning-output detail                                                                 | Convert the single-response or delta signal into events. Never sum cumulative snapshots.                                                                       |
| DeepSeek Harness | `~/.dsh/sessions`                     | `session.jsonl.zstd` logs (concatenated Zstandard frames of JSONL events); one `assistant/message` carries `data.usage` (`inputTokens`, `outputTokens`, optional cache read/write, reasoning) | Decompress per frame boundary; `inputTokens` is disjoint and `outputTokens` includes reasoning, so treat absent cache as known zero and reasoning as a detail. |

Client formats are private implementation details that may change. Each collector therefore owns format detection, version handling, and redacted fixtures.

## 4. Product behavior

### First run

1. Discover supported local stores.
2. Explain that only usage metadata is imported.
3. Import all accessible history with progress, per-client status, and cancellation.
4. Build normalized projections and open the overview as soon as useful partial data exists.
5. Persist a cursor and provenance fingerprint for every source so restarting is idempotent.

### Normal operation

- Scan once at application launch.
- Refresh incrementally about every 30 seconds while the window is open.
- Offer an immediate manual refresh.
- Stop collection when the application exits; no background process remains.
- A transiently locked, partially written, or unavailable source is delayed and reported, not treated as empty.

## 5. Architecture

```mermaid
flowchart LR
    OC["OpenCode SQLite"] --> A["Read-only client collectors"]
    PI["Pi session records"] --> A
    CC["Claude Code session records"] --> A
    CX["Codex JSONL events"] --> A
    DH["DeepSeek Harness JSONL.zstd logs"] --> A
    A --> N["Validation, de-duplication, normalization"]
    PC["Versioned model and price catalog"] --> N
    N --> DB["Monitor SQLite archive"]
    DB --> Q["Typed query service"]
    Q --> IPC["Restricted Electron IPC"]
    IPC --> UI["Desktop dashboard"]
```

### Process boundaries

- Electron main process owns filesystem access, SQLite, ingestion, scheduling, and exports.
- The renderer owns presentation only and cannot read arbitrary local files.
- A narrow preload API exposes typed queries, refresh commands, settings, deletion, and export operations.
- Enable context isolation and disable renderer Node integration.

React with TypeScript is the recommended renderer implementation, but the data contracts and collectors must not depend on React.

## 6. Canonical usage model

One model response becomes one `Usage Event`. A conceptual event contains:

```text
id
occurred_at_utc
source_client
source_record_fingerprint
source_session_id_hash
observed_provider
observed_model
canonical_model_mapping_version?
project_id?
workspace_id?
uncached_input_tokens
cache_read_input_tokens
cache_write_input_tokens
output_tokens
reasoning_output_tokens_detail
reported_total_tokens?
normalized_total_tokens?
normalization_status
api_equivalent_cost?
price_entry_id?
price_status
source_presence
```

Identifiers originating in client logs should be stored only when needed for stable joins; otherwise store a keyed local hash. The raw allowlisted usage fields may be retained for future re-normalization, but the enclosing message or conversation object must not be copied.

### Token categories

The four mutually exclusive top-level categories are:

1. Uncached input
2. Cache-read input
3. Cache-write input
4. Output

Reasoning is an output detail when reported and is never added to output a second time.

Use a three-state category interpretation:

- `known`: the source reports a reliable value, including a reported zero.
- `not_applicable`: the provider contract establishes that the category does not exist; it contributes zero.
- `unknown`: the source or adapter cannot establish a value; it must not silently become zero.

`normalized_total_tokens` is the sum of the four categories only when every category is known or not applicable. Keep a provider-reported total separately for reconciliation; disagreement is a visible data-quality state rather than an automatic overwrite.

### Provider-specific rules

- For OpenAI-style usage, cached input is a subset of reported input: uncached input is reported input minus cached input. Reasoning is a subset of output.
- For Anthropic-style usage, base input, cache creation, and cache reads are separate categories and are summed exactly once.
- Pi records are mapped according to their reported provider and format version.
- Codex cumulative totals are reconciliation snapshots. Only a per-response value or a validated delta may form a Usage Event.
- DeepSeek Harness `inputTokens` is already disjoint (cache reads subtracted out) and `outputTokens` already includes reasoning. Treat an absent cache field as a known zero and never add reasoning to output a second time. The session header supplies the working directory and session id; per-step usage comes from the `assistant/message` event.

## 7. Identity and attribution

### Model identity

- Preserve provider and model identifiers exactly as reported as the Observed Model.
- Apply a versioned mapping to a Canonical Model only when the match is reliable.
- Never merge aliases based only on similar display names.
- A mapping correction triggers an explicit re-projection while preserving original identity.

### Project identity

- A Project is the logical codebase.
- A Workspace is a concrete directory or Git worktree.
- Prefer sanitized Git identity for grouping. Remove credentials from remotes and store a local fingerprint rather than a credential-bearing URL.
- Worktrees belonging to the same logical repository share a Project but remain distinct Workspaces.
- A non-Git directory initially acts as both Project and Workspace.
- Allow explicit user corrections because forks, remotes, copied directories, and renamed paths cannot always be inferred perfectly.

## 8. API-equivalent cost

- Token usage is the primary metric.
- API-equivalent cost is an analytical estimate, never labeled simply as cost or spend.
- Match provider, exact model or validated mapping, Token category, service tier when known, and event time against a versioned price catalog.
- Store the applied price entry and catalog version with the projection.
- Unknown or ambiguous pricing produces an unknown estimate, never zero or a guessed value.
- Historical estimates do not change silently after a price update.
- An explicit current-price revaluation may be displayed separately without replacing the event-time estimate.

## 9. Local persistence

Use an application-owned SQLite database in the current user's application-data directory. The schema should separate:

- source registrations and collector health;
- ingestion cursors and source fingerprints;
- Usage Events and allowlisted original usage fields;
- Projects, Workspaces, sessions, Observed Models, and mappings;
- versioned price catalogs and applied prices;
- user corrections and display settings.

Enable migrations, transactions, foreign keys, and indexes for time, client, project, workspace, model, and session queries.

### Source handling

- Source databases and files are always read-only.
- JSONL collectors persist byte offsets, ignore incomplete trailing lines until complete, and detect truncation or rotation.
- SQLite collectors use short read transactions and retry later on lock contention.
- Re-importing the same source record must be idempotent.
- If a source disappears, retain its imported Usage Events and mark provenance unavailable.
- Only explicit deletion inside the monitor removes archived usage.

## 10. Privacy and security

The ingestion boundary is allowlist-based. Collect only timestamps, usage numbers, client/provider/model identity, project/workspace attribution, non-content session linkage, price provenance, and de-duplication fingerprints.

Never persist or emit to logs:

- prompts or responses;
- tool inputs or outputs;
- file contents, patches, images, or attachments;
- API keys, access tokens, refresh tokens, cookies, or remote credentials;
- complete source JSON objects containing conversational fields.

V1 relies on Windows user-profile permissions rather than database-level encryption. Store the database under the user's application-data directory, restrict renderer access through Electron IPC, redact diagnostic logs, and provide explicit deletion of monitor data.

## 11. Dashboard

### Overview

- Default to Today; offer 7 days, 30 days, All, and custom ranges.
- Show total normalized Tokens, the four-category breakdown, response count, and API-equivalent cost coverage/value.
- Show a usage-over-time trend.
- Let the ranking view switch among Agent Client, Project, and Canonical Model.
- Show recent or highest-usage sessions for drill-down.
- Always show last synchronization time, collector errors, unknown Token coverage, unmapped models, and unpriced usage.

### Time

- Store timestamps in UTC.
- Default grouping and display to the system time zone, currently `Asia/Hong_Kong`.
- Allow the display time zone to be pinned or changed without rewriting events.
- Mark timestamps inferred from source data that lacked time-zone information.

### Trust cues

Every aggregate should make data quality visible: complete, partial, unknown, inferred, or stale. A plausible-looking number with incomplete coverage is worse than an explicit gap.

## 12. Failure behavior

- One broken collector does not block other clients or the dashboard.
- Schema changes produce a clear unsupported-format state and preserve the last successful data.
- Partial files, locked databases, and interrupted imports resume safely.
- Duplicate events are rejected by stable source provenance, not by comparing Token values alone.
- Price or model mapping failures affect only estimates and grouping, never erase raw Observed Usage.
- The application reports remediation without exposing source content in errors.

## 13. Verification strategy

Create minimal, synthetic or aggressively redacted fixtures for each supported client format. Never commit the user's real session files.

Required test layers:

- Collector contract tests for discovery, parsing, cursoring, rotation, truncation, and schema-version failures.
- Normalization tests for OpenAI-style, Anthropic-style, Pi provider variants, OpenCode aggregates, and Codex cumulative snapshots.
- Ingestion tests proving repeat imports and crash recovery do not duplicate events.
- Pricing tests across effective dates, cache categories, unknown models, and explicit revaluation.
- Project/workspace identity tests for Git roots, worktrees, clones, forks, renamed paths, and non-Git folders.
- Privacy tests asserting forbidden content fields never cross the collector boundary or enter logs/database rows.
- Electron boundary tests proving the renderer cannot access arbitrary files or unrestricted database operations.
- End-to-end tests for first import, live refresh, filters, time zones, deletion, and a degraded collector.

## 14. V1 acceptance criteria

V1 is complete when:

1. Existing history from every locally available supported client can be imported without modifying its source.
2. Re-running an import produces no duplicate Usage Events.
3. New supported usage appears within 60 seconds while the app is open.
4. Closing the window leaves no monitoring process running.
5. Response-level totals reconcile with representative source samples or show an explicit discrepancy.
6. The dashboard can attribute usage by date, Agent Client, Project, Workspace, model, and session.
7. Unknown Token categories, model mappings, prices, timestamps, and stale collectors remain visibly unknown.
8. A database inspection confirms that no prompt, response, credential, or tool output was persisted.
9. Source-session deletion does not remove archived metadata, while explicit monitor deletion does.
10. The Windows packaged application can rebuild its database from remaining sources and recover cleanly from an interrupted import.

## 15. Suggested implementation sequence

1. Scaffold the secure Electron main/preload/renderer boundary and application SQLite migrations.
2. Define collector contracts, Usage Event validation, provenance, and privacy allowlists.
3. Implement and fixture-test one JSONL collector end to end, then add the other clients independently.
4. Add normalization, model mappings, versioned pricing, project/workspace resolution, and re-projection jobs.
5. Build overview and drill-down queries before polishing charts.
6. Add incremental scheduling, health states, deletion, packaging, and end-to-end verification.

The collector contract is the deepest module: client-format instability remains inside adapters, while the rest of the application depends only on validated Usage Events and explicit data-quality states.
