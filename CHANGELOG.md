# Changelog

## v1.1.1 (2027-01-02)

### 修复
- **思维链完整流式展示与流式点击切换**：`thinkingDisplay` 为 `expanded` 时流式输出期间不再被尾窗截断为最后 10 行（不再显示 `│ …` 或按 20 行/2048 字符裁切）；`collapsed` 模式仍保持 10 行紧凑预览。同时允许流式输出期间点击思考块即时在全文与 10 行预览间切换，并在思考结束后保留本次手动展开/收起状态。
- **思考块增量换行缓存**：按已闭合段落（`\n` / `\r\n` / `\r`）缓存已排版并着色的行，流式追加 delta 时仅重排当前尾段，避免多段落长思维链 O(N²) 重复排版及正文流式输出期间重复重排历史思考块（不含换行的超长单段在 `expanded` 流式下仍会重排尾段）；宽度变化、调用 `invalidate()`、`clear()` 与 `/think-clean` 更新时自动失效缓存；修复 `tailSourceLines` 字符截断边界可能劈开 UTF-16 代理对的问题。

### 更新
- 版本号、安装脚本、Banner 及全部 17 份 README 统一更新至 `v1.1.1`。

## v1.1.0 (2027-01-02)

安全边界、稳定性、性能与多语言支持的综合改进版本；`/model` 新增「从 Pi 导入」入口。

### 安全与边界
- **项目 hooks 信任门**：项目内 `.yoop/hooks.json` 默认不再自动执行；首次打开项目需显式信任（记录到 `~/.yoop/trusted-projects.json`），未信任只跑全局 hooks；hook 子进程环境改为白名单，不再继承完整环境变量。
- **权限收紧**：项目 `config.json` 的 `permission` 不再生效，权限只认用户级 `~/.yoop/settings.json` 或启动参数；权限档位做枚举校验，非法值回退 `ask` 并 fail-closed（不再误当 `auto`）；`ask` 档 bash 确认展示完整命令（不再截断 80 字符）。
- **路径边界统一**：guard 与 Pi 工具共用同一路径解析（`~`/`@`/`file://` 前缀、Windows 盘符、symlink/junction 按真实路径判定）；修复 `..foo` 文件名误拦截。
- **检查点**：改为 `.yoop/checkpoints/` 独立小文件 + 总字节预算（4MB / 40 条）与淘汰；按字节保存原文件（GBK/UTF-16 在 `/undo` 不再写成乱码）；加载时做完整形状 + 项目边界校验；`/undo` 前校验当前指纹（STALE 二次确认）。
- **Pi 目录红线**：取消 `~/.pi/agent` 可写回退，只用 `~/.yoop/agent`；`/model` 新增「从 Pi 导入」选项（用户主动触发，幂等防重复）。
- 共享 JSON 加跨进程文件锁（settings / recent / sessions-index / hooks / providers / 项目 config），多窗口不再互相覆盖。
- 跨会话 `send_message`：`readonly` 档禁止发送；接收端先展示来源与内容、确认后才注入。
- `providers.json` 全字段校验、非法条目丢弃并告警；POSIX 下以 0600/0700 权限保存。
- 其它：`config.json` 为 `null` 的 TypeError、跨平台路径大小写比较、hooks 写回保留原始文档等。

### 修复
- `/retry` 改用 Pi 真实契约（`appendContextEdit` + `state.messages`），不再重发用户消息；重试目标从当前会话推导，切换会话不再串。
- headless 模式：模型失败不再当成功（`ok:false`、非 0 退出）；初始化错误统一捕获，`--json` 恒输出合法 JSON。
- mailbox：读确认分离、崩溃可恢复（`.reading.*` 回收）、`stop()` 不丢消息。
- 错误卡只在确认不再重试后渲染；斜杠命令错误边界（不再崩 TUI）；`text_stats` 大数组不再爆栈。
- 终端：编辑器去 shell 注入、启动失败报告失败；Windows PowerShell 启动参数正确转义；外部编辑走临时副本、校验后原子替换。
- diff 末尾换行行数、shortPath 兄弟目录、`/btw` 临时文件与 fallback、split-chapters 跨卷误报等。

### 性能
- Pi 目录解析缓存 + 文件系统候选优先（启动少 1.5~2.7s）；Windows 项目选择器 powershell 解析缓存。
- 状态栏 / 提示词 / 技能 / 禁词热路径缓存（状态栏每帧 39 次 fs 操作 → 0 次读盘；`composeSystemPrompt` 293 次 fs → 31 次）。
- 思考块流式渲染尾窗化、`@` 补全文件索引缓存、子代理增量预览、cli 懒加载、`/resume` 索引单次加载、sessions-index 上限。

### i18n（17 语种全量补齐）
- 词典 133 → 486 键；14 个非主语言缺失键全部补齐（16 个非中文 locale 共补 6675 条译文）。
- 34 个 UI 文件硬编码中文全部迁入词典；ask 词表并入主词典（`askT` 委托 `t()`）。
- `t()` / `I18nKey` 强类型键 + 插值 + 缺键 fail-fast；check-arch 门禁提升为 17 语种全量键对齐 + `src/ui/**` 禁止硬编码中文。

### 质量门禁 · 文档 · 发布
- check-arch 改用词法扫描：动态 import、裸包、`any` 全位置、循环依赖、entry 层规则、`console`/TODO/空 catch、零测试模块门禁（零测试运行时模块 25 → 0，5 个纯类型模块豁免）。
- tsconfig 开 `noUnusedLocals` / `noUnusedParameters` / `noImplicitOverride` / `noUncheckedSideEffectImports` / `noEmitOnError`；`verify` 精简为 `check:arch && check:release && npm test`。
- Pi 引擎版本锁定：`piEngine` 声明 `1.5.0`（`>=1.5.0 <1.6.0`），启动校验，安装脚本 / CI 精确版本。
- 发布链路：打包生成 `SHA256SUMS` 并安装时校验；新增 `check:release` 版本一致性门禁；CI 增加 Windows + Node 22.19/24 矩阵与 tag 触发的 release job。
- 文档：`docs/usage.md` 重写、README 命令数 / 技能数 / 清单与代码对齐、`AGENTS.md` 作为唯一规则源。
- `@types/node` 降到 `^22`，与 `engines >=22.19.0` 对齐。
- 测试 104 → 240；新增 14 个测试文件。

### 已知边界
- core/agent 内部生成的部分提示串与 CLI/headless 中文输出未入词典（当前仅覆盖 UI 层）。
- Pi 运行时类型仍为手工对齐 + 真实类型探针测试（Pi 非本地依赖，未改为直接 `import type`）。

### 更新
- 版本号、安装脚本、Banner 及全部 17 份 README 统一更新至 `v1.1.0`。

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
