# Yoop（YarnLoop）文档索引

Yoop（YarnLoop）是独立终端小说/创意写作 Agent CLI（TypeScript ESM、Node >= 22.19、零运行时依赖）。底层动态加载全局 `@earendil-works/pi-coding-agent` 与 `@earendil-works/pi-tui`，UI 层不包含 Pi 品牌；受支持的 Pi 版本区间与锁定安装版本见 `package.json` 的 `piEngine`（当前 `>=1.5.0 <1.6.0`，锁定安装 `1.5.0`）。

## 按任务查阅

| 你要做什么 | 读哪份文档 |
| --- | --- |
| 启动 Yoop、了解斜杠命令、快捷键与调用边界 | [usage.md](./usage.md) |
| 定制提示词、模块、统一禁词、个人/主题提示词、Skills、18 家厂商预设 | [customization.md](./customization.md) |
| 修改 Yoop 源码、理解分层架构、跑测试与验收门禁 | [architecture.md](./architecture.md) |
| 查看仓库开发不变量（硬约束） | [../AGENTS.md](../AGENTS.md) |

## 目录速查

- **包/仓库根目录**：`docs/`、`data/`（初始预设/模块/5 个默认初始技能 `book-deconstruction`、`novel-structure-audit`、`oil-write`、`web-search`、`yoop-best-practices`/17 语言/厂商预设）、`src/`、`dist/`、`bin/yoop.mjs`、`scripts/`、`external-skill/yoop/`。
- **全局运行目录**：`~/.yoop/`（可用环境变量 `YOOP_HOME` 覆盖）。
- **项目元数据目录**：`<项目>/.yoop/`（`config.json`、`theme.md`、可选 `skills/`）。
- **只读回退目录**：`~/.pi/agent/`（**绝不允许修改**）。
