# 架构与二次开发规范（architecture.md）

修改 Yoop 源码前，请先阅读仓库根目录的 `../AGENTS.md`。

## 分层边界（由 `scripts/check-arch.mjs` 自动校验）

| 层级 | 目录 | 允许导入 | 职责 |
| --- | --- | --- | --- |
| Core | `src/core/` | `node:*`, `src/core/` | 领域类型、路径、`.yoop` 项目、权限、文件指纹、提示词、禁词、Skills、模型槽位、压缩、i18n、外部 Agent 指南 |
| Agent | `src/agent/` | `node:*`, `src/core/`, `src/agent/` | Pi SDK 桥接、统一 `tool-guard`、会话历史、重试接力、子代理、`ask_*` 工具 |
| UI | `src/ui/` | `node:*`, `src/core/`, `src/agent/`, `src/ui/` | TUI 布局、浮层、工具卡片、状态栏、菜单、精简 `app.ts` 编排 |
| Data | `data/` | 静态资产 | `main/`、`modules/`、`skills/`（默认初始技能）、`providers.json`、`i18n/`（17 语言） |
| Docs | `docs/` | Markdown | 索引与用户/外部 Agent 文档 |

## 自动强校验硬限制

1. 单个 `src/**/*.ts` 文件不超过 **380 行**；超限前先按职责拆分。
2. 禁止显式 `any`、`@ts-ignore`、`@ts-expect-error`、`@ts-nocheck`。
3. `src/` 下不允许残留 `.mjs` 文件。
4. `data/i18n/{zh-CN,zh-TW,en}.json` 键集合必须 100% 对齐；其余 14 种语言必须合法且含全部核心键，无未知键或空字符串。
5. `data/providers.json` 必须覆盖全部 18 个厂商分组。
6. `data/skills/*/SKILL.md` 必须包含合法 YAML frontmatter（`name`、`description`）。

## 不可违背的产品红线

1. 不默认绑定 `cwd`：无 `--project` 参数时必须弹出项目选择器。
2. 绝不修改 `~/.pi/agent/`；Yoop 只写 `~/.yoop/` 与 `<项目>/.yoop/`。
3. 主会话与子代理的 `tool_call` / `tool_result` 必须统一经 `src/agent/tool-guard.ts`（权限档位 + 项目边界 + `FileFingerprintStore` + 统一禁词提醒/打回）。
4. 权限语义：默认 `ask`；`readonly` 禁写和 `bash`；`ask` 在 `write`/`edit`/`bash` 前确认；`auto` 允许项目内写和 `bash`。
5. `ban-words-preset` 模块只读并去重汇入 `hard-ban-words`，不得独立注入系统提示词。
6. `/model` 与 `/thinking` 保持为两个独立命令。
7. 禁用一切 `Ctrl+C` 快捷键绑定，退出统一走 `Ctrl+Q` / 空 `Ctrl+D` / `/quit`。

## TDD 与必过验收门禁

行为变更或修 Bug 前先在 `test/` 编写失败测试。完成后必须在仓库根目录运行并确认退出码为 `0`：

```bash
npm run verify
```

依次执行：`tsc --noEmit` → `node ./scripts/check-arch.mjs` → `tsc` → `node --test ./test/*.test.mjs`。

打包发布时由 `package.json` 的 `files` 字段明确包含 `bin`、`dist`、`data`、`docs`、`AGENTS.md`。
