<div align="center">

# Personal Usage Monitor

A private, Windows-first desktop dashboard for tracking local AI-agent token usage, cache efficiency, and API-equivalent cost — with switchable **Pixel RPG HUD** and **Classic** themes.

[![CI](https://img.shields.io/github/actions/workflow/status/HHN224/toeken-monitor/ci.yml?style=for-the-badge&label=CI)](https://github.com/HHN224/toeken-monitor/actions)
[![GitHub Release](https://img.shields.io/github/v/release/HHN224/toeken-monitor?style=for-the-badge&sort=date)](https://github.com/HHN224/toeken-monitor/releases/latest)
[![Electron 43](https://img.shields.io/badge/Electron-43-47848F?style=for-the-badge&logo=electron&logoColor=white)](https://www.electronjs.org/)
[![React 19](https://img.shields.io/badge/React-19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)

</div>

![Personal Usage Monitor — Pixel RPG HUD Theme](docs/preview/pixel-rpg.png)

<details>
<summary><strong>More Previews: Compact Pixel HUD &amp; Classic Dark Theme</strong></summary>

#### Compact Pixel HUD Mode

![Compact Pixel HUD Mode](docs/preview/pixel-hud.png)

#### Classic Dark Theme

![Classic Dark Theme](docs/preview/classic-dark.png)

</details>

## What is this?

Personal Usage Monitor reads **metadata only** from your local AI coding agents (timestamps, token categories, model/provider IDs, and project attribution) — never copying prompts, replies, code, or tool output. Everything stays in a local SQLite database and is priced with a versioned API-equivalent catalog so you can compare consumption across tools honestly.

- **Extensible Agent Sources (`+ Add agent`)**: Ships with 6 built-in collectors and lets you add unlimited custom AI coding agents right from the dashboard (Universal JSONL auto-detector plus all built-in log formats).
- **Pixel RPG HUD & Classic Themes**: 8-bit/16-bit RPG dashboard with custom 16×16 class emblems (including custom-colored plug emblems for user-added agents), Adventurer Level & EXP bar, Token Loot breakdown, stepped trend chart, CRT scanlines toggle, and 1-click Classic theme switch.
- **Compact HUD Mode**: Collapse into a slim status strip (`HUD` / `FULL`) built to sit next to your IDE.
- **Read-Only & Local**: Never modifies agent logs; supports one-click CSV export and local data purge.

## Supported Agent Clients

| Agent Client                 | Local Source Path                        |
| ---------------------------- | ---------------------------------------- |
| **Codex**                    | `~/.codex/sessions`                      |
| **Claude Code**              | `~/.claude/projects`                     |
| **Google Antigravity**       | `~/.gemini/antigravity/brain`            |
| **DeepSeek Harness (`dsh`)** | `~/.dsh/sessions` (`session.jsonl.zstd`) |
| **OpenCode**                 | `~/.local/share/opencode/opencode.db`    |
| **Pi Agent**                 | `~/.pi/agent/sessions`                   |

## Download (Windows)

Choose a Windows x64 build from the [latest GitHub Release](https://github.com/HHN224/toeken-monitor/releases/latest).

- **Installer (`.exe`)** — Run the setup wizard to install the app and create shortcuts.
- **Portable (`.zip`)** — Extract the entire archive and run `Personal Usage Monitor.exe`.

These builds are unsigned, so Windows SmartScreen may prompt you on first launch. Before opening the download, compare its PowerShell `Get-FileHash` SHA-256 result with `SHA256SUMS.txt`.

## Quick Start

Requires **Node.js 24+** and **pnpm 10+**.

```bash
pnpm install
pnpm dev             # launch Electron app in development
pnpm verify          # lint + typecheck + vitest + electron-vite build
pnpm package:win     # build Windows x64 NSIS installer and portable ZIP in release/
```

## Documentation

| Resource                                     | Description                                |
| -------------------------------------------- | ------------------------------------------ |
| [CONTEXT.md](CONTEXT.md)                     | Ubiquitous language and domain definitions |
| [Architecture Decision Records](docs/adr/)   | Numbered records of key design decisions   |
| [Price Catalog](src/main/pricing/catalog.ts) | Versioned API-equivalent model pricing     |
