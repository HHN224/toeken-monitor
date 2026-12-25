# Personal Usage Monitor

<div align="center">

[![CI](https://img.shields.io/github/actions/workflow/status/HHN224/toeken-monitor/ci.yml?style=for-the-badge&label=CI)](https://github.com/HHN224/toeken-monitor/actions/workflows/ci.yml)

</div>

A private, Windows-first desktop dashboard for your local AI-agent token usage. It reads only metadata — timestamps, token counts, model/provider identity, and project/workspace attribution — and never copies prompts, replies, code, or tool output.

Supported Agent Clients:

- **OpenCode** (`~/.local/share/opencode/opencode.db`)
- **Pi Agent** (`~/.pi/agent/sessions`)
- **Claude Code** (`~/.claude/projects`)
- **Codex** (`~/.codex/sessions`)
- **DeepSeek Harness** (`~/.dsh/sessions`, i.e. `session.jsonl.zstd` logs)
- **Google Antigravity desktop** (`~/.gemini/antigravity/brain`)

Antigravity usage is imported from local session transcripts. The monitor counts the recorded
uncached input, cache reads, and output for model responses and compaction steps. It attributes a
session to a workspace when Antigravity supplies a single local workspace URI in its session index.
Known Gemini 4 Neon and Hydrogen variants use the standard paid API rates in effect at the time
of the usage event. [Google AI Studio pricing](https://aistudio.google.com/docs/pricing)

## DeepSeek Harness observability

DeepSeek Harness (`dsh`) stores each session as an append-only, Zstandard-compressed JSONL log (`session.jsonl.zstd`) under `~/.dsh/sessions`. This monitor:

1. **Discovers** `~/.dsh/sessions` at startup.
2. **Decompresses** the session logs (concatenated Zstandard frames) in the secure main process.
3. **Parses** one Usage Event per `assistant/message`, reading provider-reported `inputTokens`, `outputTokens`, and optional cache read/write + reasoning, plus the session header for the working directory and session id.
4. **Ingests incrementally** by file signature; event de-duplication makes re-reading a growing file safe.
5. **Prices** observed DeepSeek models (`deepseek-v4-flash`, `deepseek-v4-pro`, `deepseek-v4-flash-vision-exp`) at their off-peak API rates, regardless of which DSH gateway name reported them.

## Working with the source

```bash
pnpm install
pnpm verify          # lint + typecheck + test + build
pnpm dev             # run the Electron app in development
pnpm build           # build the unbundled app
pnpm package:win     # build the Windows NSIS installer into release/
```

`pnpm verify` runs the full quality gate (eslint, `tsc --noEmit`, vitest, `electron-vite build`).

> Note: the collector reads session logs with the Zstandard API built into the Node.js runtime that Electron embeds. Electron 43 ships Node 24.x, which includes `node:zlib` `zstd*` support, so no extra native dependency is required.

## Documentation

| Resource                                     | Description                                                                          |
| -------------------------------------------- | ------------------------------------------------------------------------------------ |
| [CONTEXT.md](CONTEXT.md)                     | Ubiquitous language: the project's defined terms and what not to call them.          |
| [Architecture decision records](docs/adr/)   | Numbered, append-only records of the significant design decisions, with an index.    |
| [Price catalog](src/main/pricing/catalog.ts) | The versioned API-equivalent price entries used to price usage events at event time. |

## Data location

- Monitor database: the Electron `userData` directory (`usage-monitor.db`), kept entirely local.
- Sources are always read-only; the monitor never modifies an Agent Client's records.

## Privacy

Only allowlisted usage metadata is collected and persisted. The renderer is sandboxed and communicates through a narrow typed preload API; it cannot read arbitrary local files or source conversation content.
