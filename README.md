<div align="center">

<img src="docs/assets/banner.svg" alt="Yoop — 开启你的 Yarn Loop" width="100%" />

<p align="center">
  <b>简体中文</b> ·
  <a href="docs/readme/README.zh-TW.md">繁體中文</a> ·
  <a href="docs/readme/README.ja.md">日本語</a> ·
  <a href="docs/readme/README.en.md">English</a> ·
  <a href="docs/readme/README.vi.md">Tiếng Việt</a> ·
  <a href="docs/readme/README.es.md">Español</a> ·
  <a href="docs/readme/README.ru.md">Русский</a> ·
  <a href="docs/readme/README.ko.md">한국어</a> ·
  <a href="docs/readme/README.id.md">Bahasa Indonesia</a> ·
  <a href="docs/readme/README.hi.md">हिन्दी</a> ·
  <a href="docs/readme/README.bo.md">བོད་ཡིག</a> ·
  <a href="docs/readme/README.mn.md">Монгол</a> ·
  <a href="docs/readme/README.ug.md">ئۇيغۇرچە</a> ·
  <a href="docs/readme/README.fr.md">Français</a> ·
  <a href="docs/readme/README.th.md">ไทย</a> ·
  <a href="docs/readme/README.eo.md">Esperanto</a> ·
  <a href="docs/readme/README.tr.md">Türkçe</a>
</p>

<br/>

[![Release](https://img.shields.io/github/v/release/Yabuki0707/Yoop?style=for-the-badge&color=F59E0B&label=RELEASE)](https://github.com/Yabuki0707/Yoop/releases/tag/v1.1.0)
[![CI](https://img.shields.io/github/actions/workflow/status/Yabuki0707/Yoop/ci.yml?style=for-the-badge&label=CI%20VERIFY)](https://github.com/Yabuki0707/Yoop/actions)
[![License](https://img.shields.io/badge/LICENSE-MITNC--1.1-111827?style=for-the-badge&labelColor=1F2937)](./LICENSE)
[![Node](https://img.shields.io/badge/NODE-%3E%3D22.19-22C55E?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TYPESCRIPT-STRICT-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](./tsconfig.json)
[![Powered by Pi](https://img.shields.io/badge/ENGINE-Pi%20SDK-F97316?style=for-the-badge)](https://github.com/Yabuki0707/Yoop)
[![Languages](https://img.shields.io/badge/LANGUAGES-17-6366F1?style=for-the-badge)](#%E4%B8%83%E5%A4%A7%E5%AE%9E%E6%88%98%E7%A1%AC%E5%8A%9F%E5%A4%AB)

<br/>

[![⚡ 一键安装](https://img.shields.io/badge/%E2%9A%A1_%E4%B8%80%E9%94%AE%E5%AE%89%E8%A3%85-F59E0B?style=for-the-badge&logoColor=black)](#-%E4%B8%80%E9%94%AE%E5%AE%89%E8%A3%85)
[![🔥 为什么做 Yoop](https://img.shields.io/badge/%F0%9F%94%A5_%E4%B8%BA%E4%BB%80%E4%B9%88%E5%81%9A_Yoop-18181B?style=for-the-badge)](#-%E4%B8%BA%E4%BB%80%E4%B9%88%E5%81%9A-yoop)
[![🧱 六层提示词](https://img.shields.io/badge/%F0%9F%A7%B1_%E5%85%AD%E5%B1%82%E6%8F%90%E7%A4%BA%E8%AF%8D-18181B?style=for-the-badge)](#1-%E5%85%AD%E5%B1%82%E4%B9%90%E9%AB%98%E5%BC%8F%E5%8F%AF%E7%83%AD%E9%87%8D%E8%BD%BD%E6%8F%90%E7%A4%BA%E8%AF%8Dprompt)
[![🧠 母语思维链](https://img.shields.io/badge/%F0%9F%A7%A0_%E6%AF%8D%E8%AF%AD%E6%80%9D%E7%BB%B4%E9%93%BE-18181B?style=for-the-badge)](#2-%E6%AF%8D%E8%AF%AD%E6%80%9D%E7%BB%B4%E9%93%BE--think-clean-%E5%AE%88%E5%8D%AB%E6%AF%8D%E8%AF%AD%E8%B4%9E%E6%B4%81)
[![🪝 Hooks 钩子](https://img.shields.io/badge/%F0%9F%AA%9D_Hooks_%E9%92%A9%E5%AD%90-18181B?style=for-the-badge)](#3-%E7%A1%AE%E5%AE%9A%E6%80%A7%E7%94%9F%E5%91%BD%E5%91%A8%E6%9C%9F%E9%92%A9%E5%AD%90hooks)
[![📦 Release v1.1.0](https://img.shields.io/badge/%F0%9F%93%A6_Release_v1.1.0-DC2626?style=for-the-badge)](https://github.com/Yabuki0707/Yoop/releases/tag/v1.1.0)

<br/>

> **给自由创作者的独立终端写作 Agent。**
> **不搞官僚审批流，不喂上下文设定蛀虫，不搞无审查阉割与道德说教——让你不必先熬十年文笔，也能把脑子里的梦想与创意打磨成最好的作品。**

</div>

---

## 🔥 为什么做 Yoop？

写了几十万字 AI 小说后，你会发现市面上的工具几乎走入了两个死胡同：

| 维度 | 商业 AI 写作站（预制菜工厂） | 重型开源小说流水线（OA 审批流） | **Yoop（YarnLoop）** |
|---|---|---|---|
| **创作流程** | 套几百个“黄金三章”模板，批量吐预制菜 | 强制“九阶段门禁审批、未批准不准跳阶段” | **零强制流程**：按题材与体量因地制宜自己搭 |
| **设定与上下文** | 站内黑盒截断，长篇失忆 | 还没写正文先逼建世界书/角色契约/状态库，**设定蛀虫吃光上下文** | **作者掌握故事**，按需长出轻量设定，拒绝象牙塔 |
| **提示词透明度** | 完全黑盒，连底层模型都不给看 | 几千字死规矩硬焊进流水线，极难改 | **六层乐高式 JSON/MD 热重载**，一字不藏，实时预览 |
| **创作自由度** | 严苛审查 + 动辄说教拒写 | 绑定单一宿主与重型依赖 | **支持无审查与破甲扩展开关**（`/setting` + 模块按需启用），把创作权还给作者 |
| **文笔与“人味”** | 浓重翻译腔与 AI 味 | 往提示词硬塞禁词把模型憋出病句 | **17 语种母语思维链 + `/think-clean` 洁净** + **写后分层禁词扫描** |
| **开放与魔改** | 闭源双层抽水（会员 + 币） | 寄生重型宿主，难以二开 | **开源（MITNC-1.1）+ 轻量基于 Pi 引擎**，纯 TS 易魔改，甚至自带外部 Skill 让 AI 帮你改 Yoop |

> [!IMPORTANT]
> **Yoop 不是给“全自动无脑推书机器”用的。**
> 我们的核心信仰只有一句话：**守住创作者的心流——即灵感与故事的 Yarn Loop。** 我们提供趁手的积木，但绝不用任何死板规矩去绑架你的创作自由。

---

## ⚡ 一键安装

> 前置要求：**Node.js >= 22.19**（脚本会自动检测并自动安装底层 Pi 引擎 `@earendil-works/pi-coding-agent`）。安装脚本与首次启动会自动识别系统语言（支持全部 17 种内置语言，匹配不到时回退 `zh-CN`）。

### Windows（推荐 · PowerShell 一行搞定，无需管理员权限）

```powershell
irm https://raw.githubusercontent.com/Yabuki0707/Yoop/main/install.ps1 | iex
```

### macOS / Linux（一行搞定）

```bash
curl -fsSL https://raw.githubusercontent.com/Yabuki0707/Yoop/main/install.sh | bash
```

### 不习惯命令行？直接下载 Release 压缩包

前往 [**Releases v1.1.0**](https://github.com/Yabuki0707/Yoop/releases/tag/v1.1.0) 下载 `yoop-v1.1.0.zip`，解压后直接双击里面的 **`双击安装-Windows.cmd`** 即可完成安装。

### 开发者 / 魔改源码安装

```bash
git clone https://github.com/Yabuki0707/Yoop.git
cd Yoop
npm install -g @earendil-works/pi-coding-agent
npm install && npm run build && npm link
yoop
```

---

## 七大实战硬功夫

### 1. 六层乐高式可热重载提示词（`/prompt`）

所有规则全部拆成独立 JSON / Markdown 文件，改完即生效无需重启，随时一键预览最终拼接的系统提示词：

```mermaid
flowchart LR
    L1["1. 身份定义<br/>identity.json<br/>（含无审查破甲开关 / 子代理独立身份）"]
    L2["2. 标准写作基座<br/>craft-base.json<br/>（仅按需挂载，自由预设不绑架）"]
    L3["3. 主风格预设<br/>防鱼八股 / 去文青 / 简洁自由..."]
    L4["4. 可开关模块积木<br/>母语思维链 / 活人感 / 破甲 / 禁词 / 多版本竞稿"]
    L5["5. 全局个人口味<br/>~/.yoop/prompts/taste.md"]
    L6["6. 单书主题设定<br/><项目>/.yoop/theme.md"]

    L1 --> L2 --> L3 --> L4 --> L5 --> L6
```

- **因地制宜、按需装配**：空格键随时开关模块，支持「终端内编辑器 + 外部编辑器」双模式修改。
- **创作无审查与破甲扩展**：内置**身份定义破甲开关**（`/setting` 一键切换 `identity.json` 扩展接口）与独立无审查创作模块（`/prompt` 按需勾选），并且为子代理单独预留了 `subagent-identity.json` 扩展接口——打破莫名其妙的道德说教与题材束缚，彻底释放成年人的虚构创作想象力。
- **闲聊也懂分寸**：日常闲聊跟你的节奏走，不强行拉回工作、不说教、不写议论文结尾。

---

### 2. 母语思维链 + `/think-clean` 守卫“母语的贞洁”

> [!TIP]
> **重度 AI 写小说最重要的实战真相**：AI 写中文小说，**必须用母语思维链**！如果模型用英文思考再吐出中文，本质上就是生硬机翻——翻译腔爆表、AI 味极浓且狗屁不通。

Yoop 做了独家双保险：
1. **思维链母语指定模块**：支持 **17 种语言**（简中 / 繁中 / 日 / 英 / 韩 / 藏 / 蒙 / 维等），要求模型在思考阶段就用对应母语推演语感、节奏与台词。
2. **`/think-clean` 原生思维链洁净**：连写几轮后杂乱的历史推理会悄悄拖垮后文“人味”。`/think-clean`（支持 `/think-clean [n]` 洗最近 n 轮、`/think-clean --strip` 清空，以及每轮写完自动阻塞清洗）在**不破坏对话脉络**的前提下洗净垃圾推理上下文，并严格锁定你的母语——**保证母语的贞洁，绝不让半句杂乱翻译腔污染下一章**。

---

### 3. 确定性生命周期钩子（`/hooks`）

凡是机械活，交给零 token 确定性脚本，别占模型脑子。默认全关，在 `/hooks` 里按需添加、空格启停、试跑排错、支持终端内/外部编辑 `hooks.json` 及 `.mjs` 脚本：

- **写后正文汇报字数与节奏**（`post_write` · 提醒 AI）：不粗暴对所有 `.md` 刷屏，而是提醒 AI **自己判断刚写的是不是正文**（跳过大纲/设定/人物卡），是正文再调 `text_stats` 按番茄规则上报净字数与段长均方差分布。
- **中文标点硬伤轻体检**（`post_write` · 提醒 AI）：纯脚本零 token 抓未闭合引号/括号与连续重复标点，无硬伤完全静默。
- **Git 过量未提交改动提醒**（`turn_end` · **仅提醒作者，绝不打扰 AI**）：仅在改动超阈值（默认 ≥3 文件或 ≥80 行，可自定义）时温和提醒你整理 commit 说明，**绝不擅自自动 commit 制造 Git 屎山**。
- **写作完成提示音 / 桌面通知**（`turn_end`）：挂机等长章节或子代理竞稿时自动提醒。

---

### 4. 写后分层禁词扫描 & 番茄规则字数节奏体检

- **写后分层禁词**：不把几百个禁词硬塞进提示词把模型憋出病句，而是写完自动按 **严格禁止 / 重复禁止（≥2）/ 高频禁止** 三档扫描，支持无 / 提醒 / 打回重写，并支持一键挂载通用 AI 味 / 防鱼口癖预设词包。
- **内置 `text_stats` 工具**：按番茄网文规则统计净字数，同时输出段落极值、均长、方差、标准差与可控区间频率表，一眼看穿“砖头大段”还是“过度碎句”。

---

### 5. 护心流的并行与安全护栏

- **故事分叉与双终端并行**：`/branch` 从任意历史节点无损分叉新会话；`/btw` 一键弹出第二个终端并行查设定/改别章；每个会话拥有唯一会话号，两个窗口的 Agent 可通过 `send_message` 互相传话。
- **可视化子代理竞稿**：主 Agent 编排好上下文与必读文件清单，派子代理并行出 2–4 版候选供你挑；主模型 / 子代理模型 / 备用重试模型三槽独立配置。
- **改稿零焦虑**：`@文件名` 项目内模糊引用补全、停靠在输入框上方的**红绿行级 Diff 预览**、三档权限（只读 / 询问 / 自主）、`/undo` 文件级检查点撤回、**oh-my-pi 式文件指纹锁**（手动改稿后 AI 绝不会无视覆盖）。

---

### 6. 开箱即用的内置技能（`/skills`）

遵循渐进式披露、零外部依赖，全部按需触发不抢戏：

- **Yoop 最佳实践（`yoop-best-practices`）**：帮你搭自己的写作工作流——核心前提是单靠 Skill 抹不掉模型的 AI 味；按手里模型区分**副驾驶 / 全自动 / 学徒**三种模式、提示约束松紧、提醒文档人工过眼防屎山、区分网文灵动灵感与固定设定、倡导像扩散模型一样多版**抽卡**。
- **采访式写作（`oil-write`）**：改编自 [`oil-oil/oil-write`](https://github.com/oil-oil/oil-write)（MIT），不替作者编观点和桥段——每轮追问 1–2 个关键问题、按需记录原话轮次（短篇对话内走完不硬建文件）、先定主心骨与大纲、补白处由作者复述后再成文；同时支持**非虚构**（观点文/教程/复盘/长帖）与**轻量故事/章节采访**，并联动 `web-search` 核对一手事实。
- **拆书分析（`book-deconstruction`）**：像懂行的书友兼编辑陪你翻书——小片段直接在对话里拆透、不硬建吃灰文件；按书选镜头（通用骨架 / 语感与活人感 + 原文切片 + `text_stats` 呼吸量化 / 商业连载 / 短篇反转）；长篇才启用零依赖 `split-chapters.mjs` 扫索引与分批笔记，汇总不重扫全书。
- **联网搜索（`web-search`）**：Tavily 优先、DeepSeek Search API 兜底（缺 Key 自动提示配置，不瞎编结果）。
- **轻量结构体检（`novel-structure-audit`）**：作者掌握故事，拒绝无脑堆设定象牙塔；仅在你主动要求检查设定/伏笔/连续性时触发。

---

### 7. 开源、轻量、极易魔改 & 外部 Agent 协作

- **纯 TypeScript 清晰三层架构**（`core → agent → ui`，零运行时第三方依赖，由脚本强制校验单文件 ≤380 行与零 `any`），基于轻量 Pi 引擎，没有任何黑盒。
- **支持非交互管道模式（`-p` / `--print` / `--json`）**，并自带面向外部 Agent 的标准 Skill（[`external-skill/yoop`](external-skill/yoop/SKILL.md)），终端内输入 `/agent-prompt` 即可复制一段提示词，让 Claude Code 等外部 Agent 直接安装调用 Yoop，甚至替你魔改 Yoop。

---

## 📋 详细清单（点击展开）

<details>
<summary><b>⌨️ 全部斜杠命令速查（20 个核心命令）</b></summary>

| 命令 | 说明 |
|---|---|
| `/prompt` | 六层提示词编排（身份 / 子代理身份 / 基座 / 主预设 / 模块 / 个人口味 / 单书主题 / 实时预览） |
| `/hooks` | 生命周期钩子管理（启停 / 预置添加 / 新建 / 逐项修改 / 试跑 / 内外双编 JSON 与脚本） |
| `/skills` | 技能管理与 `/skill:<名>` 直接调用（内置采访式写作、拆书、联网搜索、轻量结构体检、工作流最佳实践） |
| `/model` | 18 家厂商预设管理 + 主模型 / 子代理模型 / 备用模型三槽切换 |
| `/thinking` | 推理思考强度调节（off / minimal / low / medium / high / xhigh） |
| `/think-clean` | 洁净历史原生思维链（`/think-clean [n] [--strip]`） |
| `/mode` | 三档权限切换（只读 / 询问 / 自主） |
| `/agents` | 查看与管理运行中的可视化子代理 |
| `/branch` | 从历史节点无损分叉新故事线或回退重写 |
| `/btw` | 基于当前上下文弹出新终端并行工作 |
| `/resume` | 恢复历史会话 |
| `/undo` | 按文件检查点撤回本会话内的修改 |
| `/compact` | 小说专用上下文压缩 |
| `/retry` | 重试上次失败请求（`/retry -f` 切备用模型重试） |
| `/project` | 切换或新建小说项目目录 |
| `/setting` | 全局设置（17 语种 UI、默认权限、思维链展开方式、破甲开关、外部编辑器等） |
| `/agent-prompt` | 一键生成并复制“让外部 Agent 安装并使用 yoop skill”提示词 |
| `/new` / `/help` / `/quit` | 新会话 / 帮助 / 退出（也支持 `Ctrl+Q` 或空输入 `Ctrl+D`；`Ctrl+C` 彻底解放给复制） |

</details>

<details>
<summary><b>🔌 内置 18 家模型厂商与网关预设</b></summary>

`DeepSeek` · `MiMo (API/订阅)` · `MiniMax (API/订阅)` · `GLM 智谱 (API/订阅)` · `阿里百炼 (国内/海外/订阅)` · `Kimi (国内/海外/订阅)` · `阶跃星辰` · `OpenRouter` · `硅基流动` · `OpenCode Go / Zen` · `腾讯混元` · `Gemini API` · `火山方舟 (API/套餐)` · `Ollama` · `LM Studio` · `Magpie AI 网关` · `CCSwitch AI 网关` · `自定义 OpenAI/Anthropic/Gemini 兼容端点`

</details>

<details>
<summary><b>🌍 支持的 17 种界面与思维链母语</b></summary>

简体中文 (`zh-CN`) · 繁體中文 (`zh-TW`) · 日本語 (`ja`) · English (`en`) · Tiếng Việt (`vi`) · Español (`es`) · Русский (`ru`) · 한국어 (`ko`) · Bahasa Indonesia (`id`) · हिन्दी (`hi`) · བོད་སྐད (`bo`) · Монгол (`mn`) · ئۇيغۇرچە (`ug`) · Français (`fr`) · ไทย (`th`) · Esperanto (`eo`) · Türkçe (`tr`)

界面菜单、提示、通知、错误卡与 ask 浮层均提供上述 17 种语言的完整译文。

</details>

<details>
<summary><b>📚 更多定制文档与架构指南</b></summary>

- [定制指南（提示词 / 模块 / 禁词 / 破甲扩展）](docs/customization.md)
- [架构与开发规范（AGENTS.md）](AGENTS.md)
- [面向外部 Agent 的 Yoop Skill](external-skill/yoop/SKILL.md)
- [更新日志（CHANGELOG.md）](CHANGELOG.md)

</details>

---

## 📄 许可证

本项目采用最新 [**MIT + No Capture License (`MITNC-1.1`)**](./LICENSE)（`SPDX-License-Identifier: LicenseRef-MITNC-1.1`）：
- 对绝大多数个人创作者、开源社区与合规商业使用者，享有与 MIT 同等的免费使用、修改、分发与商用自由；
- 明确保留对“捕获公共知识训练模型却对公众搞不对称封锁/特权门控的 AI 实体”的一切权利。

---

<div align="center">

**如果 Yoop 帮你找回了写小说的顺手与心流，欢迎点一颗 ⭐ Star！**

*开启你的 Yarn Loop。*

</div>
