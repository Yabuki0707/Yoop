---
name: yoop
description: 介绍、调用、配置和二次开发 Yoop（YarnLoop）独立终端写作 Agent。涵盖 CLI 启动、斜杠命令、快捷键、热加载提示词/模块/禁词、Skill 目录与默认初始技能（含 web-search）、厂商预设、源码分层架构及校验门禁。当用户询问 Yoop 是什么、要求其他 Agent 调用或修改 Yoop、自定义提示词/模块/Skill/厂商、或排查 Yoop 行为时使用。
---

# Yoop（YarnLoop）使用与开发指南

本技能随 Yoop 打包在 `data/skills/yoop/`，首次启动会自动释放到 `~/.yoop/skills/yoop/` 作为默认初始技能（与 `web-search` 同机制）。它既服务于 Yoop 自身，也用于向其他 Agent 准确说明如何调用、定制和修改 Yoop。

## 1. Yoop 是什么

- **定位**：Yoop（YarnLoop）是独立终端小说/创意写作 Agent CLI（TypeScript ESM、Node >= 22.19、零运行时依赖）。
- **底座**：动态加载全局 `@earendil-works/pi-coding-agent` 与 `@earendil-works/pi-tui` 作为 Agent/TUI 引擎；UI 层不得出现 Pi 品牌。
- **数据隔离**：
  - 全局运行目录：`~/.yoop/`（可通过环境变量 `YOOP_HOME` 覆盖）。
  - 项目目录：`<项目>/.yoop/`（含 `config.json`、`theme.md`、可选 `skills/`）。
  - **`~/.pi/agent/` 仅作只读回退，绝不允许修改。**
- **源码仓库**（本地开发）：通常位于用户桌面 `yoop/` 目录（例如 `C:\Users\Yabuk\Desktop\yoop`），运行 `yoop --version` 确认全局命令已指向 `bin/yoop.mjs` → `dist/cli.js`。

## 2. 如何调用 Yoop

### CLI 启动

```bash
yoop                  # 启动并强制弹出项目选择器（不默认绑定 cwd）
yoop --project <dir>  # 直接绑定/初始化指定项目目录（未初始化时自动创建 .yoop/）
yoop -v, --version    # 查看版本（输出 yoop 0.1.0 (YarnLoop)）
yoop -h, --help       # 查看命令行帮助
```

> **调用限制（外部 Agent 必读）**：Yoop 当前是交互式全屏 TUI（`TuiAltScreen`），**没有** `--print` / `-p` 非交互单轮执行参数。外部 Agent 不要在无 TTY 管道里直接运行 `yoop` 期望拿到文本输出；如需与 Yoop 协同写作，应直接读写 `<项目>/` 与 `<项目>/.yoop/` 下的文件，或让用户在终端打开 Yoop。

### 交互式斜杠命令

| 命令 | 作用 |
| --- | --- |
| `/model` | 三槽位模型选择（主 Agent 模型、默认子代理模型、备用模型）+ 18 家厂商/API 预设管理 |
| `/thinking` | 独立切换思考强度（`off` / `minimal` / `low` / `medium` / `high` / `xhigh`） |
| `/mode` | 切换项目权限档位：`readonly`（只读）、`ask`（允许后修改，默认）、`auto`（自主） |
| `/prompt` | 编排主预设、热加载模块、个人提示词（全局 `taste.md`）、主题提示词（项目 `theme.md`）、预览系统提示词 |
| `/skills` | 管理已发现的 Skills（启用/禁用、查看/编辑 `SKILL.md`、立即调用） |
| `/skill:<名称> [任务]` | 直接调用指定 Skill（如 `/skill:web-search 查唐代坊市宵禁`） |
| `/agents` | 查看运行中/已完成的子代理状态与输出、清空或中断全部 |
| `/resume` | 恢复当前项目的历史会话或开启新会话 |
| `/branch` | 从历史提问节点回退分叉（直接重写 / 保留小说交接单摘要后分叉） |
| `/compact [要求]` | 按小说交接单压缩上下文，保留硬事实、场景物理状态、伏笔与文风约束 |
| `/project` | 切换或新建项目（桌面 / 文档 / 指定目录 / 原生目录选择器） |
| `/setting` | 厂商预设、17 种界面语言、默认权限、外部编辑器、关键路径查看 |
| `/retry` / `/retry fallback` | 重试上次请求；带 `fallback`（或 `-f`）临时切备用模型接力，结束后必切回主模型 |
| `/new` | 开启全新会话 |
| `/help` / `/quit` | 查看帮助 / 退出 |

### 快捷键

- `Enter` 发送，`Shift+Enter` 换行，`↑↓` 历史，`PgUp/PgDn` 滚动
- `Ctrl+O` 展开/折叠工具调用卡片
- `Esc` 中断当前生成或取消弹窗
- `Ctrl+Q`（或空输入框 `Ctrl+D`、`/quit`）退出 Yoop
- **`Ctrl+C` 不承担任何功能**（保留给系统复制，禁止重新绑定）

## 3. 如何修改 Yoop

先判断属于**运行时热配置**还是**源码二次开发**，优先走热配置。

### A. 运行时定制（无需改源码、无需重启）

| 定制内容 | 文件位置 | 说明 |
| --- | --- | --- |
| 主系统提示词预设 | `~/.yoop/prompts/main/*.json` | 热加载；内置 5 套：`anti-fish-bagu`、`short-spoonfeed`、`concise-free`、`anti-literary-fluff`、`anti-defensive` |
| 系统提示词模块 | `~/.yoop/prompts/modules/*.json` | 热加载；`summary` 仅用于 UI 展示，**不**注入系统提示词；`ban-words-preset`（`editable: false`）只向 `hard-ban-words` 汇入词表 |
| 个人喜好提示词 | `~/.yoop/prompts/taste.md` | 全局常驻，跨项目生效 |
| 项目主题提示词 | `<项目>/.yoop/theme.md` | 仅对当前项目生效 |
| 项目配置 | `<项目>/.yoop/config.json` | 保存 `name`、`permission`、`mainPrompt`、`modules`、`moduleOptions` |
| 全局设置 | `~/.yoop/settings.json` | 语言、默认权限、三槽位模型、`disabledSkills` 等 |
| 厂商与 API 预设 | `~/.yoop/agent/providers.json` | 覆盖 18 组厂商（API / 订阅套餐 / 本地 / 网关 / 自定义），勿写 `~/.pi/agent/` |
| 用户/项目 Skills | `~/.yoop/skills/` 或 `<项目>/.yoop/skills/` | 优先级：`项目` > `全局` > `共享 ~/.agents/skills/`（共享目录只读扫描，绝不写入） |

内置默认初始 Skills（打包于仓库 `data/skills/`，启动时按缺失补齐复制到 `~/.yoop/skills/`）：
- `yoop`：本技能，说明 Yoop 介绍、调用、定制与开发规范。
- `web-search`：纯 `SKILL.md` + `scripts/search.mjs`（走 `bash`，优先 `TAVILY_API_KEY`，保底 `DEEPSEEK_API_KEY`）。

新增默认初始 Skill 时，放在仓库 `data/skills/<name>/SKILL.md`（含 YAML `name` 和 `description` frontmatter）；`ensureDefaultSkills()` 会在启动时自动将其作为初始技能复制到 `~/.yoop/skills/<name>/`。

### B. 修改 Yoop 源码

在 Yoop 仓库根目录动手前，**先阅读仓库根目录的 `AGENTS.md`**。

分层边界（由 `scripts/check-arch.mjs` 自动强校验）：

| 层级 | 目录 | 允许导入 | 职责 |
| --- | --- | --- | --- |
| Core | `src/core/` | `node:*`, `src/core/` | 类型、路径、`.yoop` 项目、权限、文件指纹、提示词、禁词、Skills、模型槽位、压缩、i18n |
| Agent | `src/agent/` | `node:*`, `src/core/`, `src/agent/` | Pi SDK 桥接、统一 `tool-guard`、会话历史、重试接力、子代理、`ask_*` 工具 |
| UI | `src/ui/` | `node:*`, `src/core/`, `src/agent/`, `src/ui/` | TUI 布局、浮层弹窗、工具卡片、状态栏、菜单、精简 `app.ts` 编排 |
| Data | `data/` | 纯 JSON / 技能资产 | `main/`、`modules/`、`skills/`、`i18n/`（17 语言）、`providers.json` |

硬性工程约束：
1. 单个 `src/**/*.ts` 文件不得超过 **380 行**；超限前先按职责拆分。
2. 禁止显式 `any`、`@ts-ignore`、`@ts-expect-error`、`@ts-nocheck`，禁止在 `src/` 留 `.mjs`。
3. `data/i18n/{zh-CN,zh-TW,en}.json` 键集合必须 100% 对齐；其余 14 种语言必须合法且含全部核心键。
4. 遵循 TDD：行为改动或修 Bug 前先在 `test/` 写失败测试。

### 必过验收门禁

任何源码或默认资产改动完成后，必须在仓库根目录运行并确认退出码为 `0`：

```bash
npm run verify
```

它会依次执行：`tsc --noEmit` → `node ./scripts/check-arch.mjs` → `tsc` → `node --test ./test/*.test.mjs`。

## 4. 不可违背的产品红线

修改时不得破坏以下约束：
1. 不默认绑定 `cwd`：无 `--project` 参数时必须先弹出项目选择器。
2. 绝不修改 `~/.pi/agent/`；Yoop 只写 `~/.yoop/` 和 `<项目>/.yoop/`。
3. 主会话和子代理的 `tool_call` / `tool_result` 必须统一经 `src/agent/tool-guard.ts`（权限档位 + 项目边界 + `FileFingerprintStore` 文件指纹防覆盖 + 统一禁词提醒/打回）。
4. 权限语义：默认 `ask`；`readonly` 禁写和 `bash`；`ask` 在 `write`/`edit`/`bash` 前确认；`auto` 允许项目内写和 `bash`（技能目录仅允许 `read`，禁止越界写）。
5. 禁词预设（`ban-words-preset`）只读并去重并入 `hard-ban-words`，不得独立注入系统提示词。
6. `/model` 与 `/thinking` 保持为两个独立命令。
7. 禁用一切 `Ctrl+C` 快捷键绑定，退出统一使用 `Ctrl+Q` / 空 `Ctrl+D` / `/quit`。
8. `data/skills/` 仅放打包默认的初始技能；修改已存在的用户技能不要强行覆盖用户在 `~/.yoop/skills/` 的改动。
