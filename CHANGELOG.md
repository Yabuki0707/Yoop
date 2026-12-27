# Changelog

## v1.0.4 (2026-12-27)

### 新增
- **17 语种 README 文档矩阵**：主 `README.md`（简体中文）顶部新增切换栏，并在 `docs/readme/` 下补齐全部其余 16 种内置语言版本（`zh-TW`、`ja`、`en`、`vi`、`es`、`ru`、`ko`、`id`、`hi`、`bo`、`mn`、`ug` RTL、`fr`、`th`、`eo`、`tr`）。
- **安装与运行时自动识别系统语言**：
  - `src/core/i18n.ts` 新增 `matchSupportedLanguage` 与 `detectSystemLanguage`（按 `YOOP_LANG` → `LC_ALL` → `LC_MESSAGES` → `LANG` → `Intl.DateTimeFormat` 匹配 17 种语言，区分简繁，未命中回退 `zh-CN`）。
  - `loadGlobalSettings()` 无用户配置时自动采用检测结果初始化 `uiLanguage` 与 `defaultCotLanguage`。
  - `install.ps1` / `install.sh` 自动识别系统语言、提示中英自适应，且仅在 `~/.yoop/settings.json` 不存在时写入默认语言配置。
- **内置最佳实践 Skill（`data/skills/yoop-best-practices`）**：简洁的工作流搭建指南——核心是「单靠 Skill 抹不掉模型的 AI 味」，涵盖副驾驶/全自动/学徒三模式、文档人过眼防屎山、灵感与固定设定的张力、不说人话模型的 4 条退路、像扩散模型一样多版抽卡、滥用无上下文束缚的子代理，以及区分「玩具」与「商业品」。

### 更新
- 版本号、安装脚本、Banner 及全部 17 份 README 统一更新至 `v1.0.4`。

## v1.0.3 (2026-12-27)

### 新增
- **内置采访式写作 Skill（`data/skills/oil-write`）**：改编自开源项目 [`oil-oil/oil-write`](https://github.com/oil-oil/oil-write)（MIT License），并按 Yoop 生态重构——去掉外部 Skill 依赖，底稿改为**按需落盘**（短篇/单章对话内记轮次不建文件，长文/多轮口述或主动要求时落盘 Markdown），联动内置 `web-search`（一手事实核验）与 `text_stats`（节奏统计）；除**非虚构**（观点文、教程、复盘、长帖）5 步流外，新增**轻量故事/章节采访分支**。
- **全新莫比乌斯 Y 品牌视觉（纳入发行包）**：包含矢量图标 `docs/assets/logo.svg`、重构后的 `docs/assets/banner.svg`，以及终端启动时渲染的 16×8 真彩半块（`▀`/`▄`）莫比乌斯 Y 徽章（`NO_COLOR` / 非 TTY 自动降级为单色块）。

### 更新
- 版本号、安装脚本（`install.ps1` / `install.sh`）、`README.md` 与 Banner 统一更新至 `v1.0.3`。

## v1.0.2 (2026-12-27)

### 重构
- **推倒重做内置拆书 Skill（`data/skills/book-deconstruction`）**：参考 1k+ Star 开源项目思路（`inkos`、`oh-story`、`screenwriting-skills`），去掉重型官僚流程与硬套爽文公式。改为**直接对话拆透、不硬建文件、原文只读一次**；按书选用 4 套镜头（通用骨架 / 语感与活人感 + 原文切片 + `text_stats` / 商业连载 / 短篇反转），仅在用户明确要全书深拆留档时才走 `scripts/split-chapters.mjs` 分批落盘。

### 文档
- **更新 `README.md`**：新增「内置技能（`/skills`）」章节，完整介绍 `book-deconstruction`、`web-search`、`novel-structure-audit` 三个内置 Skill，并更新 `v1.0.2` 下载与徽章链接。

## v1.0.1 (2026-12-27)

### 新增
- **内置拆书 skill（`data/skills/book-deconstruction`）**：参考社区高价值拆书方法论，按三层渐进式披露编写。包含零依赖 Node.js 章节扫描与分批切分脚本（`scripts/split-chapters.mjs`）、六维拆书/双时间线/三维节奏/ABC 爽点钩子与爆款机制参考（`references/framework.md`）、分批事实卡与报告模板（`references/chapter-card-template.md`）以及问题导向对标诊断表（`references/diagnosis.md`）。

### 修复
- **`yoop --version` 版本号显示错误**：从硬编码 `0.1.0` 改为动态读取 `package.json` 中的版本号。
- **安装脚本与 README 链接更新**：默认版本统一指向 `v1.0.1`。

## v1.0.0 (2026-12-27)

Yoop（YarnLoop）首个正式开源版本，面向自由创作者的独立终端写作 Agent（基于 Pi 引擎，采用 MITNC-1.1 许可）。

### 核心特性
- **六层热重载提示词体系 (`/prompt`)**：独立解耦主/子代理身份（含自由扩展/无审查破甲接口）、按需挂载标准写作基座、JSON 主风格预设、可开关模块积木、全局个人口味 `taste.md` 与单书主题 `.yoop/theme.md`，支持实时预览最终拼接的系统提示词。
- **母语思维链 + `/think-clean` 思维链洁净**：支持 17 种界面与思维链母语指定；一键洁净或清空历史原生思维链（`/think-clean [n] [--strip]`）并保持母语纯洁，消除英文硬译带来的翻译腔。
- **写后分层禁词扫描**：不靠提示词硬背，按「严格禁止 / 重复禁止 / 高频禁止」三档写后体检，支持无/提醒/打回重写与快捷词包预设。
- **确定性生命周期钩子 (`/hooks`)**：支持项目/全局分组管理、Space 快捷启停、终端内与外部编辑器双编 `hooks.json` 及脚本、试跑校验；内置 4 个默认关闭的实用预置（写后正文汇报字数节奏提示、中文标点硬伤轻体检、Git 过量改动仅提醒用户、写作完成提示音/桌面通知）。
- **番茄规则字数与段长节奏统计 (`text_stats`)**：净字数、段均、极值、方差、标准差及可控区间频率分布表。
- **心流保护与并行创作**：`/branch` 无损故事分支、`/btw` 新终端并行会话、唯一会话号 + `send_message` 跨窗通信、可视化子代理多版本竞稿、`@文件` 模糊引用、行级红绿 Diff 预览、`/undo` 检查点回退、oh-my-pi 式文件指纹防误覆盖。
- **高自由度模型与无头调用**：内置 18 家国内外 API / 订阅 / 本地模型 / 网关预设，主代理 / 子代理 / 故障备用三槽独立配置；支持 `-p` 管道模式与面向外部 Agent 的 `external-skill/yoop`。
- **一键安装与分发**：新增 `install.ps1`（Windows PowerShell）、`install.sh`（macOS/Linux）及 Release 预编译压缩包内置双击安装脚本。
