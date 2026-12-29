<div align="center">

# Personal Usage Monitor

**给你的所有本地 AI 编程工具装上一块「桌面电表」**  
离线只读统计 Token 消耗、缓存命中率与 API 等效费用，自带 **像素 RPG HUD** 与 **经典深色** 双主题。

[![CI](https://img.shields.io/github/actions/workflow/status/HHN224/toeken-monitor/ci.yml?style=for-the-badge&label=CI)](https://github.com/HHN224/toeken-monitor/actions)
[![GitHub Release](https://img.shields.io/github/v/release/HHN224/toeken-monitor?style=for-the-badge&sort=date&label=%E6%9C%80%E6%96%B0%E7%89%88%E6%9C%AC)](https://github.com/HHN224/toeken-monitor/releases/latest)
[![Windows x64](https://img.shields.io/badge/Windows-x64-0078D6?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/HHN224/toeken-monitor/releases/latest)
[![MIT License](https://img.shields.io/badge/License-MIT-49F298?style=for-the-badge)](LICENSE)

</div>

![Personal Usage Monitor 操作演示：切换统计时段、中英文界面、双主题与迷你 HUD](docs/preview/demo.gif)

<details>
<summary><strong>展开查看更多界面截图</strong></summary>

#### 简体中文 · 像素 RPG HUD

![像素 RPG HUD 的今日用量、Token 构成与缓存命中率](docs/preview/pixel-rpg-zh.png)

#### 简体中文 · 经典深色

![经典深色主题下的 30 天 Token 趋势](docs/preview/classic-dark-zh.png)

#### 桌面迷你 HUD

![迷你 HUD 中的 Token 用量、等效费用、用量事件与缓存命中率](docs/preview/pixel-hud.png)

#### English UI

![Pixel RPG HUD showing token usage and cache hit rates](docs/preview/pixel-rpg.png)

</details>

## 这是干嘛的？

同时用 Codex、Claude Code、Antigravity 等好几个 AI 编程工具写代码时，每个工具的消耗都散落在各自本地目录里。**Personal Usage Monitor** 会把这些本地统计统一汇总到一张面板里，让你一眼看清：

- **全局总账与等效花费**：统一口径统计总 Token、按输入 / 缓存读取 / 缓存写入 / 输出拆解，并按公开价格表自动换算 API 等效费用。
- **趋势曲线与缓存体检**：按天或按分钟查看消耗起伏，横向对比不同工具与模型的缓存命中率，按 **客户端 / 项目 / 模型 / 会话** 自动排行。
- **双主题 + 桌面迷你表**：支持一键切换 **像素 RPG HUD**（等级经验条、16×16 职业像素图标、CRT 扫描线开关）与 **经典深色** 主题，并可折叠成紧凑的 **迷你 HUD** 挂在编辑器旁。
- **英文 / 简体中文界面**：默认跟随系统语言，右上角可一键切换，并记住你的选择。
- **不挑工具，随时扩展（`+ Add agent`）**：内置 6 种主流采集器，也支持直接指向本地日志目录，通过 **通用 JSONL 自动识别** 接入你自己的其他 Agent。

## 隐私与安全承诺

> 只算账、不偷看，全程离线只读。

- **只读 Token 元数据**：仅提取时间戳、模型与用量数值，**绝不读取或入库**你的 Prompt、代码片段、回复原文或工具输出。
- **架构级零联网**：不挂代理、不要 API Key；内置 `monitor://app/` 自定义协议、严格 CSP（`connect-src 'none'`）与网络拦截，所有统计数据仅保存在本机 SQLite 中。
- **路径脱敏与自主可控**：自动将本机用户目录路径脱敏为 `~`，支持一键导出 CSV 或彻底清空本地记录。

## 支持的本地 AI 工具

| AI 工具                      | 默认读取路径（只读）                      |
| ---------------------------- | ----------------------------------------- |
| **Codex**                    | `~/.codex/sessions`                       |
| **Claude Code**              | `~/.claude/projects`                      |
| **Google Antigravity**       | `~/.gemini/antigravity/brain`             |
| **DeepSeek Harness (`dsh`)** | `~/.dsh/sessions` (`session.jsonl.zstd`)  |
| **OpenCode**                 | `~/.local/share/opencode/opencode.db`     |
| **Pi Agent**                 | `~/.pi/agent/sessions`                    |
| **自定义 Agent**             | 在界面右上角点 **`+ Add agent`** 自由添加 |

## 下载安装（Windows x64）

直接前往 [**GitHub Releases 最新版本**](https://github.com/HHN224/toeken-monitor/releases/latest) 下载：

- **安装包（`*-setup.exe`）**：双击按向导安装，自动创建桌面和开始菜单快捷方式。
- **便携免装版（`*-portable.zip`）**：完整解压后直接运行 `Personal Usage Monitor.exe`。

> [!NOTE]
> 发布包暂未购买商业代码签名证书，首次运行 Windows SmartScreen 可能会弹出「Windows 已保护你的电脑」，点击 **更多信息 → 仍要运行** 即可。打开前也可用 PowerShell 的 `Get-FileHash` 计算 SHA-256，与 Release 中的 `SHA256SUMS.txt` 核对。

## 本地开发与构建

环境要求：**Node.js 24+** 与 **pnpm 10+**。

```bash
pnpm install
pnpm dev             # 启动 Electron 开发模式
pnpm verify          # 运行 lint + typecheck + vitest + electron-vite build
pnpm package:win     # 在 release/ 生成 Windows x64 安装包与便携压缩包
```

## 相关文档

| 文档                                    | 说明               |
| --------------------------------------- | ------------------ |
| [CONTEXT.md](CONTEXT.md)                | 领域术语与口径定义 |
| [架构决策记录 (ADR)](docs/adr/)         | 关键设计决策记录   |
| [价格目录](src/main/pricing/catalog.ts) | API 等效费用定价表 |
| [MIT License](LICENSE)                  | 开源许可协议       |

## 贡献者

<a href="https://github.com/HHN224/toeken-monitor/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=HHN224/toeken-monitor" alt="Contributors" />
</a>
