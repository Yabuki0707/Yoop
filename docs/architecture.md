# 架构与二次开发规范（architecture.md）

修改 Yoop 源码前，请先阅读仓库根目录的 `../AGENTS.md`。规则清单以 `AGENTS.md` 为唯一来源；本文只解释分层与本地开发约束，不再维护第二份规则。

## 分层边界（由 `scripts/check-arch.mjs` + `scripts/arch-rules.mjs` 自动校验）

| 层级 | 目录 | 允许导入 | 职责 |
| --- | --- | --- | --- |
| Entry（组合根） | `src/*.ts`（`cli.ts`、`cli-args.ts`） | `node:*`、任意 `src/` | CLI 参数解析与进程装配；被 core/agent/ui 导入视为违规 |
| Core | `src/core/` | `node:*`, `src/core/` | 领域类型、路径、`.yoop` 项目、权限、文件指纹、提示词、禁词、Skills、模型槽位、压缩、i18n、外部 Agent 指南 |
| Agent | `src/agent/` | `node:*`, `src/core/`, `src/agent/` | Pi SDK 桥接、统一 `tool-guard`、会话历史、重试接力、子代理、`ask_*` 工具 |
| UI | `src/ui/` | `node:*`, `src/core/`, `src/agent/`, `src/ui/` | TUI 布局、浮层、工具卡片、状态栏、菜单、精简 `app.ts` 编排 |
| Data | `data/` | 静态资产 | `main/`、`modules/`、`skills/`（默认初始技能）、`providers.json`、`i18n/`（17 语言） |
| Docs | `docs/` | Markdown | 索引与用户/外部 Agent 文档 |
| External Skill | `external-skill/` | Claude Skill | 面向其他 Agent 的独立 `yoop` Skill；不得放入 `data/skills/` |

## 自动强校验项

完整规则清单见 `../AGENTS.md` 的 **Hard limits checked automatically**：单文件 380 行、任意类型位置的 `any` 与 TS 抑制指令、`src/` 残留 `.mjs`、全部导入形式（静态/副作用/`export * from`/`import()`/`require()`）的裸包与分层/环检测、`console.*`/TODO 标记/空 catch、17 语种 i18n 全量一致、18 组厂商预设与 Skills frontmatter、发布版本/清单/校验和一致性。

## TDD 与必过验收门禁

行为变更或修 Bug 前先在 `test/` 编写失败测试。完成后必须在仓库根目录运行并确认退出码为 `0`：

```bash
npm run verify
```

依次执行：`node ./scripts/check-arch.mjs` → `node ./scripts/check-release.mjs` → `tsc`（开启 `noEmitOnError`）→ `node --test ./test/*.test.mjs`。`npm test` 会先通过 `pretest` 构建 `dist/`。

## 不可违背的产品红线

7 条红线（含 `Ctrl+C` 禁用）以 `../AGENTS.md` 的 **Irreducible Product Invariants** 为唯一来源；权限、禁词与工具管线由 `src/agent/tool-guard.ts` 及相关测试断言，`Ctrl+C` 禁用由快捷键测试断言。

## 发布清单

发布包内容由 `package.json` 的 `files[]` 决定（当前含 `bin`、`dist`、`data`、`docs`、`external-skill`、`AGENTS.md`、`CHANGELOG.md`、`LICENSE`、`README.md`、`install.ps1`、`install.sh`）；`scripts/package-release.mjs` 直接读取该清单并追加 `package.json`，同时生成 `SHA256SUMS`。`scripts/check-release.mjs` 校验版本引用、清单与产物校验和。
