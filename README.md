<div align="center">

# Personal Usage Monitor

A private, Windows-first desktop dashboard for tracking local AI-agent token usage, cache efficiency, and API-equivalent cost — with switchable **Pixel RPG HUD** and **Classic** themes.

[![CI](https://img.shields.io/github/actions/workflow/status/HHN224/toeken-monitor/ci.yml?style=for-the-badge&label=CI)](https://github.com/HHN224/toeken-monitor/actions)
[![Electron 43](https://img.shields.io/badge/Electron-43-47848F?style=for-the-badge&logo=electron&logoColor=white)](https://www.electronjs.org/)
[![React 19](https://img.shields.io/badge/React-19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Windows](https://img.shields.io/badge/Windows-First-0078D4?style=for-the-badge)](https://github.com/HHN224/toeken-monitor)

</div>

![Personal Usage Monitor — Pixel RPG HUD Theme](docs/preview/pixel-rpg.png)

## What is this?

Personal Usage Monitor reads **metadata only** from your local AI coding agents — timestamps, token categories, model/provider identifiers, and workspace attribution — without copying prompts, replies, source code, or tool output. Everything is normalized into a single local SQLite database and priced with a versioned API-equivalent catalog so you can compare consumption honestly across tools.

### Highlights

- **Pixel RPG HUD & Classic Themes**: Default 8-bit/16-bit dungeon-menu UI with custom 16×16 pixel emblems for all six agent clients, Adventurer Level & EXP progression, 4-segment Token Loot breakdown, stepped trend charts, CRT scanline toggle, and 1-click switching back to the Classic dark dashboard.
- **Compact HUD Mode**: Collapse the dashboard into a slim top status strip (`HUD` / `FULL`) built to sit alongside your editor while coding.
- **Privacy by Architecture**: Local sources remain strictly read-only. The sandboxed renderer accesses data exclusively through a narrow, Zod-validated preload IPC bridge.

<details>
<summary><strong>More Previews: Compact HUD &amp; Classic Dark Theme</strong></summary>

#### Compact Pixel HUD Mode
![Compact Pixel HUD Mode](docs/preview/pixel-hud.png)

#### Classic Dark Theme
![Classic Dark Theme](docs/preview/classic-dark.png)

</details>

## Supported Agent Clients

| Agent Client | Local Source Path | Format & Notes |
| --- | --- | --- |
| **Codex** | `~/.codex/sessions` | JSONL session logs |
| **Claude Code** | `~/.claude/projects` | Project session JSONL transcripts |
| **Google Antigravity** | `~/.gemini/antigravity/brain` | Session transcripts (uncached input, cache reads, output, compaction) |
| **DeepSeek Harness (`dsh`)** | `~/.dsh/sessions` | Append-only Zstandard-compressed JSONL (`session.jsonl.zstd`) via Node 24 built-in `node:zlib` |
| **OpenCode** | `~/.local/share/opencode/opencode.db` | Local SQLite database (incremental delta read) |
| **Pi Agent** | `~/.pi/agent/sessions` | JSONL session directory |

## Architecture

```mermaid
flowchart LR
    Sources["Local Agent Logs<br/>Codex · Claude · Antigravity · DSH · OpenCode · Pi"] -->|Read-only incremental scan| Main["Electron Main Process<br/>Collectors · Normalizer · Pricing Catalog"]
    Main --> DB[("SQLite<br/>usage-monitor.db")]
    Main <-->|Typed Zod IPC| Preload["Preload Bridge"]
    Preload <--> UI["Sandboxed React Renderer<br/>Pixel RPG HUD / Classic Theme"]
```

## Quick Start

Requires **Node.js 24+** and **pnpm 10+**.

```bash
pnpm install
pnpm dev             # launch Electron app in development
pnpm verify          # lint + typecheck + vitest + electron-vite build
pnpm package:win     # build Windows NSIS installer into release/
```

> `pnpm verify` runs the complete quality gate (`eslint`, `tsc --noEmit`, `vitest run`, `electron-vite build`).

## Project Structure

```text
docs/
├── adr/               # Architecture decision records
└── preview/           # UI preview screenshots (Pixel RPG, Compact HUD, Classic)
scripts/               # Packaging and packaged-UI smoke diagnostics
src/
├── main/
│   ├── attribution/   # Git workspace / project resolver
│   ├── collectors/    # Read-only incremental collectors per agent client
│   ├── dashboard/     # Aggregated overview & trend queries
│   ├── database/      # Local SQLite connection, schema, repositories
│   ├── domain/        # Token normalization rules
│   ├── ingestion/     # Idempotent ingestion pipeline
│   ├── pricing/       # Versioned API-equivalent price catalog
│   └── security/      # Identity hashing & privacy guards
├── preload/           # Restricted typed IPC bridge
├── renderer/          # React 19 UI (Pixel RPG HUD, Classic theme, custom pixel icons)
└── shared/            # Shared Zod contracts & dashboard schemas
CONTEXT.md             # Ubiquitous language definitions
```

## Documentation

| Resource | Description |
| --- | --- |
| [CONTEXT.md](CONTEXT.md) | Ubiquitous language: defined domain terms and what not to call them |
| [Architecture Decision Records](docs/adr/) | Numbered, append-only records of key design decisions |
| [Price Catalog](src/main/pricing/catalog.ts) | Versioned API-equivalent price entries applied at event time |

## Data & Privacy

- **Local storage only**: Usage metadata is stored exclusively in Electron's `userData` directory (`usage-monitor.db`).
- **Read-only sources**: Collectors never modify or delete any Agent Client's files.
- **One-click purge & export**: Export observed usage to CSV or delete all imported metadata directly from the dashboard.
