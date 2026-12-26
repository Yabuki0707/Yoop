# Yoop 浅层概览（按需参考）

本文档只提供调用 Yoop 所需的最小原理与目录说明，不展开源码细节。

## 基本工作方式

- Yoop 是一款面向小说与创意写作的终端 Agent CLI，底层复用 Pi 的 Agent 与 TUI 能力，对外保持独立品牌与写作工作流。
- 每次写作都必须绑定一个**项目目录**（`<写作项目>/.yoop/`），Yoop 默认只允许在项目目录内读写文件，并对文件做指纹比对，避免覆盖外部刚改过的内容。
- 权限默认是 `ask`（修改文件与执行命令前需要确认）；`readonly` 禁用写入与命令；`auto` 允许项目内直接写入与执行命令。

## 主要目录

- **全局目录**：`~/.yoop/`（可通过环境变量 `YOOP_HOME` 覆盖）
  - `settings.json`：语言、默认权限、默认主/子代理/备用模型等
  - `prompts/main/`、`prompts/modules/`、`prompts/taste.md`：主预设、模块与全局个人喜好
  - `skills/`：Yoop **自己**运行时使用的技能（如 `web-search`），不要把本外部技能装进这里
  - `agent/providers.json`：厂商与 API 配置
- **项目目录**：`<写作项目>/.yoop/`
  - `config.json`：项目名、权限、所选主预设与模块
  - `theme.md`：本作主题提示词
  - `skills/`：仅对该项目生效的技能
- **只读回退目录**：`~/.pi/agent/` — Yoop 仅作只读回退，**任何时候都不要修改它**。

## 最小项目交接参考

在已有项目中委派任务时，通常只需在 `<写作项目>/` 下放一份简报文件（如 `brief.md`）并启动 `yoop --project "<写作项目>"`。如果希望同时指定本作基调，可补充 `<写作项目>/.yoop/theme.md`。

## 什么时候去读完整文档

若用户进一步要求自定义提示词 JSON、添加厂商预设或修改 Yoop 源码，再从 Yoop 安装/仓库根目录读取：

- `docs/README.md`（总索引）
- `docs/usage.md`（完整命令与环境变量）
- `docs/customization.md`（配置与 JSON Schema）
- `docs/architecture.md` 与 `AGENTS.md`（仅改源码时阅读）
