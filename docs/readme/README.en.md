<div align="center">

<img src="../../docs/assets/banner.svg" alt="Yoop — Start Your Yarn Loop" width="100%" />

<p align="center">
  <a href="../../README.md">简体中文</a> ·
  <a href="README.zh-TW.md">繁體中文</a> ·
  <a href="README.ja.md">日本語</a> ·
  <b>English</b> ·
  <a href="README.vi.md">Tiếng Việt</a> ·
  <a href="README.es.md">Español</a> ·
  <a href="README.ru.md">Русский</a> ·
  <a href="README.ko.md">한국어</a> ·
  <a href="README.id.md">Bahasa Indonesia</a> ·
  <a href="README.hi.md">हिन्दी</a> ·
  <a href="README.bo.md">བོད་ཡིག</a> ·
  <a href="README.mn.md">Монгол</a> ·
  <a href="README.ug.md">ئۇيغۇرچە</a> ·
  <a href="README.fr.md">Français</a> ·
  <a href="README.th.md">ไทย</a> ·
  <a href="README.eo.md">Esperanto</a> ·
  <a href="README.tr.md">Türkçe</a>
</p>

<br/>

[![Release](https://img.shields.io/github/v/release/Yabuki0707/Yoop?style=for-the-badge&color=F59E0B&label=RELEASE)](https://github.com/Yabuki0707/Yoop/releases/tag/v1.0.4)
[![CI](https://img.shields.io/github/actions/workflow/status/Yabuki0707/Yoop/ci.yml?style=for-the-badge&label=CI%20VERIFY)](https://github.com/Yabuki0707/Yoop/actions)
[![License](https://img.shields.io/badge/LICENSE-MITNC--1.1-111827?style=for-the-badge&labelColor=1F2937)](../../LICENSE)
[![Node](https://img.shields.io/badge/NODE-%3E%3D22.19-22C55E?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TYPESCRIPT-STRICT-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](../../tsconfig.json)
[![Powered by Pi](https://img.shields.io/badge/ENGINE-Pi%20SDK-F97316?style=for-the-badge)](https://github.com/Yabuki0707/Yoop)
[![Languages](https://img.shields.io/badge/LANGUAGES-17-6366F1?style=for-the-badge)](#seven-battle-tested-capabilities)

<br/>

[![⚡ One-Click Install](https://img.shields.io/badge/%E2%9A%A1_One--Click_Install-F59E0B?style=for-the-badge&logoColor=black)](#-one-click-install)
[![🔥 Why Yoop](https://img.shields.io/badge/%F0%9F%94%A5_Why_Yoop-18181B?style=for-the-badge)](#-why-yoop)
[![🧱 6-Layer Prompts](https://img.shields.io/badge/%F0%9F%A7%B1_6--Layer_Prompts-18181B?style=for-the-badge)](#1-six-layer-hot-reloadable-lego-prompts-prompt)
[![🧠 Native CoT](https://img.shields.io/badge/%F0%9F%A7%A0_Native_CoT-18181B?style=for-the-badge)](#2-native-language-chain-of-thought--think-clean-protecting-native-purity)
[![🪝 Hooks](https://img.shields.io/badge/%F0%9F%AA%9D_Hooks-18181B?style=for-the-badge)](#3-deterministic-lifecycle-hooks-hooks)
[![📦 Release v1.0.4](https://img.shields.io/badge/%F0%9F%93%A6_Release_v1.0.4-DC2626?style=for-the-badge)](https://github.com/Yabuki0707/Yoop/releases/tag/v1.0.4)

<br/>

> **An independent terminal writing agent for free creators.**
> **No bureaucratic approval gates, no lore-bloat termites devouring your context window, no censored neutering or moral lecturing — craft the dreams and ideas in your head into your best work without grinding ten years of prose drills first.**

</div>

---

## 🔥 Why Yoop?

After writing hundreds of thousands of words of AI fiction, you quickly realize almost every tool on the market falls into one of two dead ends:

| Dimension | Commercial AI Writing Sites (Pre-Made Meal Factory) | Heavyweight OSS Novel Pipelines (Corporate Approval Flow) | **Yoop (YarnLoop)** |
|---|---|---|---|
| **Workflow** | Slaps on hundreds of "golden opening 3 chapters" templates and churns out fast-food prose | Enforces "9-stage gated approvals; no skipping until approved" | **Zero forced workflow**: build what fits your genre and length |
| **Lore & Context** | Opaque server-side truncation; long stories get amnesia | Forces worldbooks, character contracts, and state DBs before a single chapter is written — **lore termites eat your context alive** | **The author owns the story**: grow lightweight lore on demand, skip the ivory tower |
| **Prompt Transparency** | Total black box — won't even show the underlying model | Thousands of rigid rules welded into the pipeline; painful to modify | **6-layer Lego JSON/MD hot-reload**, nothing hidden, live preview |
| **Creative Freedom** | Heavy censorship + lecturing and refusals at every turn | Locked to a single host and bloated dependencies | **Uncensored & restriction-bypass toggles** (`/setting` + opt-in modules), returning creative control to the author |
| **Prose & Human Voice** | Thick translationese and unmistakable AI slop | Stuffing banned words into prompts until the model writes broken sentences | **17-language native CoT + `/think-clean`** + **post-write tiered banned-word scanning** |
| **Openness & Hacking** | Closed-source double-dipping (subscription + tokens) | Parasitic on heavyweight hosts; hard to extend | **Open source (MITNC-1.1) + lightweight Pi engine**; pure TS, easy to hack, even ships an external Skill so AI can help you modify Yoop |

> [!IMPORTANT]
> **Yoop is not built for "hands-off, brain-off book-spamming machines."**
> Our core conviction fits in one sentence: **protect the creator's flow — the Yarn Loop of inspiration and story.** We hand you sharp building blocks, never rigid bureaucracy that hijacks your creative freedom.

---

## ⚡ One-Click Install

> Prerequisite: **Node.js >= 22.19** (the script detects it automatically and installs the underlying Pi engine `@earendil-works/pi-coding-agent`).
>
> The installer (`install.ps1` / `install.sh`) and first-run settings auto-detect your system language, matching all 17 built-in languages (falling back to `zh-CN`).

### Windows (Recommended · One PowerShell line, no admin required)

```powershell
irm https://raw.githubusercontent.com/Yabuki0707/Yoop/main/install.ps1 | iex
```

### macOS / Linux (One line)

```bash
curl -fsSL https://raw.githubusercontent.com/Yabuki0707/Yoop/main/install.sh | bash
```

### Prefer not to use the CLI? Download the Release archive

Go to [**Releases v1.0.4**](https://github.com/Yabuki0707/Yoop/releases/tag/v1.0.4), download `yoop-v1.0.4.zip`, extract it, and double-click **`双击安装-Windows.cmd`** (the Windows one-click installer script inside the archive).

### Developer / Source Install

```bash
git clone https://github.com/Yabuki0707/Yoop.git
cd Yoop
npm install -g @earendil-works/pi-coding-agent
npm install && npm run build && npm link
yoop
```

---

## Seven Battle-Tested Capabilities

### 1. Six-Layer Hot-Reloadable Lego Prompts (`/prompt`)

Every rule lives in its own JSON / Markdown file. Edits take effect immediately with zero restarts, and you can preview the final assembled system prompt anytime:

```mermaid
flowchart LR
    L1["1. Identity Definition<br/>identity.json<br/>(uncensored bypass toggle / separate subagent identity)"]
    L2["2. Standard Craft Base<br/>craft-base.json<br/>(mounted on demand; never hijacks free presets)"]
    L3["3. Primary Style Preset<br/>Anti-formulaic / De-melodrama / Minimal Free..."]
    L4["4. Toggleable Module Blocks<br/>Native CoT / Human Voice / Bypass / Banned Words / Multi-Draft"]
    L5["5. Global Personal Taste<br/>~/.yoop/prompts/taste.md"]
    L6["6. Per-Book Theme<br/>&lt;project&gt;/.yoop/theme.md"]

    L1 --> L2 --> L3 --> L4 --> L5 --> L6
```

- **Tailored & modular**: toggle modules anytime with `Space`; edit via either the built-in terminal editor or your external editor.
- **Uncensored writing & bypass extensions**: includes a built-in **identity bypass toggle** (switch the `identity.json` extension hook from `/setting`) plus a standalone uncensored module (check it on demand in `/prompt`), and reserves a dedicated `subagent-identity.json` hook for subagents — cutting through pointless moralizing and genre handcuffs so adult fiction keeps its full imagination.
- **Knows how to just chat**: casual conversation follows your pace — no nagging to "get back to work," no lecturing, no essay-style wrap-ups.

---

### 2. Native-Language Chain of Thought + `/think-clean` (Protecting Native Purity)

> [!TIP]
> **The single biggest field truth of heavy AI fiction writing**: when an AI writes in Chinese (or your native tongue), it **must think in that native language**. Thinking in English and outputting another language is just stiff machine translation — maximum translationese, thick AI smell, and clunky nonsense.

Yoop gives you double insurance:
1. **Native-language CoT module**: supports **17 languages** (Simplified/Traditional Chinese, Japanese, English, Korean, Tibetan, Mongolian, Uyghur, and more), instructing the model to work out rhythm, tone, and dialogue in the target language *during* its reasoning pass.
2. **`/think-clean` native reasoning hygiene**: after several turns of drafting, messy historical reasoning silently erodes the "human voice" of later chapters. `/think-clean` (supports `/think-clean [n]` for the last `n` turns, `--strip` to wipe, and automatic blocking cleanup after each turn) scrubs stale reasoning blocks **without breaking conversational continuity**, strictly locking your native language — **preserving native purity so not half a line of translationese leaks into the next chapter**.

---

### 3. Deterministic Lifecycle Hooks (`/hooks`)

Hand every mechanical chore to zero-token deterministic scripts instead of wasting model brainpower. All hooks are off by default; add, toggle (`Space`), test-run, and edit `hooks.json` or `.mjs` scripts in-terminal or externally via `/hooks`:

- **Post-write chapter word count & rhythm report** (`post_write` · notifies AI): doesn't blindly spam every `.md` file — asks the AI to **decide whether what it just wrote is actual prose** (skipping outlines/lore/character cards), then calls `text_stats` to report net character count and paragraph-length variance under Fanqie web-novel rules.
- **Lightweight Chinese punctuation sanity check** (`post_write` · notifies AI): pure zero-token script catching unclosed quotes/brackets and repeated punctuation; completely silent when clean.
- **Excessive uncommitted Git changes reminder** (`turn_end` · **author only, never interrupts AI**): gently nudges you to write a clean commit when changes exceed a customizable threshold (default ≥3 files or ≥80 lines) — **never auto-commits to pollute your Git history**.
- **Completion chime / desktop notification** (`turn_end`): pings you automatically when long chapters or parallel subagent drafts finish while you're away.

---

### 4. Post-Write Tiered Banned-Word Scan & Fanqie Rhythm Stats

- **Post-write tiered banned words**: instead of cramming hundreds of forbidden words into prompts and giving the model verbal constipation, Yoop scans *after* writing across three tiers — **strictly banned / repeat-banned (≥2) / frequency-capped** — with `none / warn / reject-and-rewrite` actions and one-click preset packs for generic AI clichés and formulaic tics.
- **Built-in `text_stats` tool**: counts net characters using Fanqie web-novel rules and outputs paragraph min/max, mean, variance, standard deviation, and configurable length-bucket distributions — revealing "wall-of-text bricks" vs. "over-fragmented one-liners" at a glance.

---

### 5. Flow-Safe Parallelism & Safety Guardrails

- **Story branching & dual-terminal parallelism**: `/branch` forks a new session losslessly from any past turn; `/btw` pops open a second terminal carrying the current context to check lore or edit another chapter in parallel. Every session has a unique ID, so agents in two windows can message each other via `send_message`.
- **Visual subagent multi-drafting**: the main agent curates context and required reading lists, then spawns subagents in parallel to produce 2–4 competing candidates for you to pick from; main / subagent / fallback-retry model slots are configured independently.
- **Zero-anxiety revision**: `@filename` fuzzy project references, **red/green line-level Diff previews** docked above the input box, three permission modes (read-only / ask / autonomous), `/undo` file-level checkpoint rollbacks, and **oh-my-pi–style file fingerprint locks** (manual edits you make are never silently overwritten).

---

### 6. Ready-to-Use Built-In Skills (`/skills`)

Built with progressive disclosure and zero external dependencies — triggered only when needed so they never steal the spotlight:

- **Yoop Best Practices (`yoop-best-practices`)**: helps you shape your own writing workflow — starting from the premise that a Skill alone won't erase a model's AI smell; splits usage into **co-pilot / autonomous / apprentice** modes by model strength, tunes prompt strictness, encourages human review of docs to avoid clutter, separates nimble web-novel ideas from fixed canon, and champions diffusion-style multi-draft **gacha pulls**.
- **Interview-Driven Writing (`oil-write`)**: adapted from [`oil-oil/oil-write`](https://github.com/oil-oil/oil-write) (MIT). Never fabricates opinions or plot twists on the author's behalf — asks 1–2 sharp questions per turn, records verbatim answers on demand (short pieces finish right in chat without creating stray files), locks the spine and outline first, and drafts only after the author fills in the blanks in their own words. Supports both **non-fiction** (essays, tutorials, retros, long posts) and **lightweight story/chapter interviews**, pairing with `web-search` for first-hand fact checking.
- **Book Deconstruction (`book-deconstruction`)**: like a savvy reader-friend and editor flipping pages beside you — short excerpts are dissected straight in chat without creating dusty files. Picks the right lens per book (universal skeleton / voice & human feel + verbatim slices + `text_stats` cadence metrics / commercial serial / short-story twist). For full-length books, invokes zero-dependency `split-chapters.mjs` for index scanning and batched notes so summaries never re-scan the entire novel.
- **Web Search (`web-search`)**: Tavily first, DeepSeek Search API fallback (prompts you to configure keys when missing instead of hallucinating results).
- **Lightweight Structure Audit (`novel-structure-audit`)**: the author owns the story and refuses pointless lore towers; activates only when you explicitly ask to check worldbuilding, foreshadowing, or continuity.

---

### 7. Open Source, Lightweight, Hackable & External-Agent Ready

- **Clean three-layer pure TypeScript architecture** (`core → agent → ui`, zero runtime third-party dependencies, enforced by scripts checking ≤380 lines per file and zero `any`) on top of the lightweight Pi engine — no black boxes.
- **Non-interactive pipe mode (`-p` / `--print` / `--json`)** plus a standard external-agent Skill ([`external-skill/yoop`](../../external-skill/yoop/SKILL.md)). Type `/agent-prompt` to copy a ready-made prompt that lets Claude Code or other external agents install, invoke, or even customize Yoop for you.

---

## 📋 Full Reference (Click to Expand)

<details>
<summary><b>⌨️ All Slash Commands (19 Core Commands)</b></summary>

| Command | Description |
|---|---|
| `/prompt` | 6-layer prompt composer (identity / subagent identity / base / preset / modules / personal taste / book theme / live preview) |
| `/hooks` | Lifecycle hook manager (toggle / add presets / create / edit per item / dry-run / in-terminal & external editing of JSON and scripts) |
| `/skills` | Skill manager & direct `/skill:<name>` invocation (interview writing, book deconstruction, web search, structure audit, workflow best practices) |
| `/model` | 18 provider presets + independent main / subagent / fallback model slots |
| `/thinking` | Reasoning effort control (`off` / `minimal` / `low` / `medium` / `high` / `xhigh`) |
| `/think-clean` | Scrub historical native chain-of-thought blocks (`/think-clean [n] [--strip]`) |
| `/mode` | Three permission modes (read-only / ask / autonomous) |
| `/agents` | Inspect and manage active visual subagents |
| `/branch` | Fork a new storyline losslessly from any history node or rewind and rewrite |
| `/btw` | Open a second terminal seeded with current context for parallel work |
| `/resume` | Resume a past session |
| `/undo` | Roll back file edits made in this session via file checkpoints |
| `/compact` | Novel-specific context compaction |
| `/retry` | Retry the last failed request (`/retry -f` retries with the fallback model) |
| `/project` | Switch or create a novel project directory |
| `/setting` | Global settings (17-language UI, default mode, CoT expansion, bypass toggle, external editor, etc.) |
| `/agent-prompt` | One-click copy of the "install and use the yoop skill" prompt for external agents |
| `/new` / `/help` / `/quit` | New session / help / quit (also `Ctrl+Q` or `Ctrl+D` on empty input; `Ctrl+C` is fully freed for copy) |

</details>

<details>
<summary><b>🔌 18 Built-In Model Providers & Gateway Presets</b></summary>

`DeepSeek` · `MiMo (API/Subscription)` · `MiniMax (API/Subscription)` · `GLM Zhipu (API/Subscription)` · `Alibaba Bailian (CN/Global/Subscription)` · `Kimi (CN/Global/Subscription)` · `StepFun` · `OpenRouter` · `SiliconFlow` · `OpenCode Go / Zen` · `Tencent Hunyuan` · `Gemini API` · `Volcengine Ark (API/Plan)` · `Ollama` · `LM Studio` · `Magpie AI Gateway` · `CCSwitch AI Gateway` · `Custom OpenAI/Anthropic/Gemini-Compatible Endpoints`

</details>

<details>
<summary><b>🌍 17 Supported UI & Native CoT Languages</b></summary>

简体中文 (`zh-CN`) · 繁體中文 (`zh-TW`) · 日本語 (`ja`) · English (`en`) · Tiếng Việt (`vi`) · Español (`es`) · Русский (`ru`) · 한국어 (`ko`) · Bahasa Indonesia (`id`) · हिन्दी (`hi`) · བོད་ཡིག (`bo`) · Монгол (`mn`) · ئۇيغۇرچە (`ug`) · Français (`fr`) · ไทย (`th`) · Esperanto (`eo`) · Türkçe (`tr`)

</details>

<details>
<summary><b>📚 Customization Docs & Architecture Guides</b></summary>

- [Customization Guide (Prompts / Modules / Banned Words / Bypass Extensions)](../../docs/customization.md)
- [Architecture & Engineering Guidelines (AGENTS.md)](../../AGENTS.md)
- [Yoop Skill for External Agents](../../external-skill/yoop/SKILL.md)
- [Changelog (CHANGELOG.md)](../../CHANGELOG.md)

</details>

---

## 📄 License

This project uses the latest [**MIT + No Capture License (`MITNC-1.1`)**](../../LICENSE) (`SPDX-License-Identifier: LicenseRef-MITNC-1.1`):
- Most individual creators, open-source communities, and compliant commercial users enjoy the same freedom as MIT — free to use, modify, distribute, and commercialize;
- All rights are explicitly reserved against AI entities that capture public knowledge to train models while imposing asymmetric closed access or privileged gating on the public.

---

<div align="center">

**If Yoop helped you reclaim the joy and flow of writing fiction, please give it a ⭐ Star!**

*Start your Yarn Loop.*

</div>
