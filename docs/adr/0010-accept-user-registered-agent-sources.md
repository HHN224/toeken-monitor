# Accept user-registered agent sources through a validated registry

The six built-in collectors cover the clients this project's author uses, but the long tail of local
agent clients writes usage metadata in the same shape: a JSONL log whose records carry a timestamp,
a model identity, and token counts. Rebuilding a dedicated collector per client cannot scale, so the
monitor accepts user-registered sources instead. A custom source is stored in a `custom_source` table
and is configured through the `+ Add agent` UI with a label, an accent color, a read format, and a
local file or folder path.

Every registration crosses the sandboxed renderer boundary as an IPC call validated by Zod: the label
is 1–48 characters, the color must be a `#rrggbb` literal, the path is at most 512 characters, and the
format is one of the known source formats. The registry expands `~` against the local home directory
and rejects anything that is not a local drive path, so a registration can never direct a collector at
a network share, a device path, or a path with control characters. Identifiers are derived from the
label as `custom-<slug>` with a numeric suffix on collision, and never reuse a built-in identifier.

Custom sources are read with the same availability probe and incremental cursor machinery as the
built-ins. The universal JSONL parser extracts only allowlisted metadata fields (timestamp variants,
model/provider variants, session and cwd variants, and token-count fields under their known names);
every other field is discarded before any record is retained, so registering an arbitrary agent cannot
start importing conversation content. When a record's `input` field is ambiguous about whether it
already includes cached tokens, the parser only treats input as cache-inclusive when the record also
carries OpenAI-style markers (`prompt_tokens`, or a `*_tokens_details.cached_tokens` field);
otherwise disjoint semantics are assumed, matching DeepSeek Harness and Anthropic conventions.

Because the number of clients is no longer fixed at build time, the `usage_event` and
`collector_state` client checks were relaxed from a closed enumeration to a length bound (schema
migration 5). This trades a database-level whitelist for validation at the IPC boundary and in the
collector mapping, and removes the need to rebuild large tables for every new registration. Removing
a custom source deletes its collector status and ingestion cursor but retains already-imported usage
events, consistent with the decision to retain imported usage after source deletion.
