# Usage Monitoring

This context describes how one person understands and compares AI consumption across developer-facing agent clients without collecting conversation content.

## Language

**Personal Usage Monitor**:
A private view of one person's AI usage across tools, projects, and models, intended for retrospective understanding rather than enforcement or organizational billing.
_Avoid_: Budget controller, team cost platform, billing system

**Agent Client**:
A developer-facing tool that orchestrates model interactions on the person's behalf. The built-in clients are OpenCode, Pi Agent, Claude Code, Codex, DeepSeek Harness, and Antigravity; additional clients may be registered locally as Custom Agent Sources.
_Avoid_: GPT, model, provider

**Codex**:
The OpenAI Agent Client whose usage is monitored alongside the other Agent Clients.
_Avoid_: GPT

**Source Record**:
A local record written by an Agent Client from which usage can be observed. It remains read-only to the Personal Usage Monitor.
_Avoid_: Monitor record, billing record

**Source Format**:
The read format used to interpret a source location, such as a client-specific JSONL dialect, a SQLite store, or Zstandard-compressed session logs. It determines which collector reads the Source Record.
_Avoid_: File extension, data type

**Custom Agent Source**:
An Agent Client registered by the person through the monitor itself, pointing at a local file or folder and read through a chosen Source Format. It is validated at registration time and its usage is attributed under a locally allocated identifier.
_Avoid_: Plugin, integration, connector

**Observed Usage**:
Token consumption recorded in an Agent Client's local Source Records. It is the monitor's primary account of usage, while provider data may later be used for reconciliation.
_Avoid_: Billable usage, absolute usage, provider usage

**Usage Event**:
A metadata-only record representing the Observed Usage associated with one model response.
_Avoid_: Daily total, session total, user turn

**Usage Metadata**:
Non-conversational facts needed to attribute and aggregate a Usage Event, such as time, client, model, project, session identifiers, Token categories, and provenance fingerprints.
_Avoid_: Prompt, response, tool output, conversation content

**API-Equivalent Cost**:
An estimate that applies public API prices to Observed Usage so models can be compared. It is not an actual charge and does not allocate subscription fees.
_Avoid_: Cost, spend, bill, actual charge

**Observed Model**:
The provider and model identifiers exactly as an Agent Client reported them.
_Avoid_: Canonical name, inferred model

**Canonical Model**:
A versioned mapping used to compare reliably identified Observed Models across Agent Clients.
_Avoid_: Observed name, guessed model

**Project**:
The logical codebase to which usage is attributed, grouping related Git checkouts and worktrees when their identity can be established.
_Avoid_: Directory, checkout, worktree

**Workspace**:
A specific local working directory or Git worktree in which an Agent Client ran.
_Avoid_: Project, repository
