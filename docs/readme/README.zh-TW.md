<div align="center">

<img src="../../docs/assets/banner.svg" alt="Yoop — 開啟你的 Yarn Loop" width="100%" />

<p align="center">
  <a href="../../README.md">简体中文</a> ·
  <b>繁體中文</b> ·
  <a href="README.ja.md">日本語</a> ·
  <a href="README.en.md">English</a> ·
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

[![Release](https://img.shields.io/github/v/release/Yabuki0707/Yoop?style=for-the-badge&color=F59E0B&label=RELEASE)](https://github.com/Yabuki0707/Yoop/releases/tag/v1.1.1)
[![CI](https://img.shields.io/github/actions/workflow/status/Yabuki0707/Yoop/ci.yml?style=for-the-badge&label=CI%20VERIFY)](https://github.com/Yabuki0707/Yoop/actions)
[![License](https://img.shields.io/badge/LICENSE-MITNC--1.1-111827?style=for-the-badge&labelColor=1F2937)](../../LICENSE)
[![Node](https://img.shields.io/badge/NODE-%3E%3D22.19-22C55E?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TYPESCRIPT-STRICT-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](../../tsconfig.json)
[![Powered by Pi](https://img.shields.io/badge/ENGINE-Pi%20SDK-F97316?style=for-the-badge)](https://github.com/Yabuki0707/Yoop)
[![Languages](https://img.shields.io/badge/LANGUAGES-17-6366F1?style=for-the-badge)](#%E4%B8%83%E5%A4%A7%E5%AF%A6%E6%88%B0%E7%A1%AC%E5%8A%9F%E5%A4%AB)

<br/>

[![⚡ 一鍵安裝](https://img.shields.io/badge/%E2%9A%A1_%E4%B8%80%E9%8D%B5%E5%AE%89%E8%A3%9D-F59E0B?style=for-the-badge&logoColor=black)](#-%E4%B8%80%E9%8D%B5%E5%AE%89%E8%A3%9D)
[![🔥 為什麼做 Yoop](https://img.shields.io/badge/%F0%9F%94%A5_%E7%82%BA%E4%BB%80%E9%BA%BC%E5%81%9A_Yoop-18181B?style=for-the-badge)](#-%E7%82%BA%E4%BB%80%E9%BA%BC%E5%81%9A-yoop)
[![🧱 六層提示詞](https://img.shields.io/badge/%F0%9F%A7%B1_%E5%85%AD%E5%B1%A4%E6%8F%90%E7%A4%BA%E8%A9%9E-18181B?style=for-the-badge)](#1-%E5%85%AD%E5%B1%A4%E6%A8%82%E9%AB%98%E5%BC%8F%E5%8F%AF%E7%86%B1%E9%87%8D%E8%BC%89%E6%8F%90%E7%A4%BA%E8%A9%9Eprompt)
[![🧠 母語思維鏈](https://img.shields.io/badge/%F0%9F%A7%A0_%E6%AF%8D%E8%AA%9E%E6%80%9D%E7%B6%AD%E9%8F%88-18181B?style=for-the-badge)](#2-%E6%AF%8D%E8%AA%9E%E6%80%9D%E7%B6%AD%E9%8F%88--think-clean-%E5%AE%88%E8%AD%B7%E6%AF%8D%E8%AA%9E%E7%9A%84%E8%B2%9E%E6%BD%94)
[![🪝 Hooks 鉤子](https://img.shields.io/badge/%F0%9F%AA%9D_Hooks_%E9%89%A4%E5%AD%90-18181B?style=for-the-badge)](#3-%E7%A2%BA%E5%AE%9A%E6%80%A7%E7%94%9F%E5%91%BD%E9%80%B1%E6%9C%9F%E9%89%A4%E5%AD%90hooks)
[![📦 Release v1.1.1](https://img.shields.io/badge/%F0%9F%93%A6_Release_v1.1.1-DC2626?style=for-the-badge)](https://github.com/Yabuki0707/Yoop/releases/tag/v1.1.1)

<br/>

> **給自由創作者的獨立終端機寫作 Agent。**
> **不搞官僚審批流程，不養吃掉上下文的設定蛀蟲，不搞閹割審查與道德說教——讓你不必先苦熬十年文筆，也能把腦海裡的夢想與創意打磨成最好的作品。**

</div>

---

## 🔥 為什麼做 Yoop？

寫了數十萬字 AI 小說後，你會發現市面上的工具幾乎都走進了兩條死胡同：

| 維度 | 商業 AI 寫作平台（調理包工廠） | 重型開源小說流水線（OA 審批流程） | **Yoop（YarnLoop）** |
|---|---|---|---|
| **創作流程** | 套幾百個「黃金三章」模板，批次吐調理包 | 強制「九階段關卡審批、未核准不准跳階段」 | **零強制流程**：依題材與篇幅因地制宜自己搭 |
| **設定與上下文** | 站內黑箱截斷，寫長了就失憶 | 還沒動筆寫正文就逼你先建世界書／角色契約／狀態庫，**設定蛀蟲吃光上下文** | **由作者掌握故事**，按需長出輕量設定，拒絕象牙塔 |
| **提示詞透明度** | 完全黑箱，連底層模型都不給看 | 幾千字死規矩硬焊進流水線，極難修改 | **六層樂高式 JSON/MD 熱重載**，一字不藏，即時預覽 |
| **創作自由度** | 嚴苛審查 + 動輒說教拒寫 | 綁定單一宿主與重型依賴 | **支援無審查與破甲擴充開關**（`/setting` + 模組按需啟用），把創作權還給作者 |
| **文筆與「人味」** | 濃重翻譯腔與 AI 味 | 往提示詞硬塞禁詞，把模型憋出滿篇怪句 | **17 語種母語思維鏈 + `/think-clean` 潔淨** + **寫後分層禁詞掃描** |
| **開放與魔改** | 閉源雙重抽成（會員 + 代幣） | 寄生在重型宿主裡，難以二次開發 | **開源（MITNC-1.1）+ 輕量基於 Pi 引擎**，純 TS 好魔改，甚至內建外部 Skill 讓 AI 幫你改 Yoop |

> [!IMPORTANT]
> **Yoop 不是給「全自動無腦推書機器」用的。**
> 我們的核心信仰只有一句話：**守住創作者的心流——也就是靈感與故事的 Yarn Loop。** 我們提供順手的積木，但絕不用任何死板規矩綁架你的創作自由。

---

## ⚡ 一鍵安裝

> 前置需求：**Node.js >= 22.19**（腳本會自動偵測並安裝底層 Pi 引擎 `@earendil-works/pi-coding-agent`）。
>
> 安裝程式（`install.ps1` / `install.sh`）與首次啟動設定會自動偵測系統語言（匹配內建 17 種語言，找不到時回退至 `zh-CN`）。

### Windows（推薦 · PowerShell 一行搞定，無需管理員權限）

```powershell
irm https://raw.githubusercontent.com/Yabuki0707/Yoop/main/install.ps1 | iex
```

### macOS / Linux（一行搞定）

```bash
curl -fsSL https://raw.githubusercontent.com/Yabuki0707/Yoop/main/install.sh | bash
```

### 不習慣命令列？直接下載 Release 壓縮檔

前往 [**Releases v1.1.1**](https://github.com/Yabuki0707/Yoop/releases/tag/v1.1.1) 下載 `yoop-v1.1.1.zip`，解壓縮後直接對裡面的 **`双击安装-Windows.cmd`** 點兩下即可完成安裝。

### 開發者／魔改原始碼安裝

```bash
git clone https://github.com/Yabuki0707/Yoop.git
cd Yoop
npm install -g @earendil-works/pi-coding-agent
npm install && npm run build && npm link
yoop
```

---

## 七大實戰硬功夫

### 1. 六層樂高式可熱重載提示詞（`/prompt`）

所有規則全部拆成獨立的 JSON / Markdown 檔案，改完即刻生效無需重啟，隨時一鍵預覽最終組裝出來的系統提示詞：

```mermaid
flowchart LR
    L1["1. 身份定義<br/>identity.json<br/>（含無審查破甲開關／子代理獨立身份）"]
    L2["2. 標準寫作基座<br/>craft-base.json<br/>（僅按需掛載，自由預設不綁架）"]
    L3["3. 主風格預設<br/>防魚八股／去文青／簡潔自由..."]
    L4["4. 可開關模組積木<br/>母語思維鏈／活人感／破甲／禁詞／多版本競稿"]
    L5["5. 全域個人口味<br/>~/.yoop/prompts/taste.md"]
    L6["6. 單書主題設定<br/>&lt;專案&gt;/.yoop/theme.md"]

    L1 --> L2 --> L3 --> L4 --> L5 --> L6
```

- **因地制宜、按需組裝**：空白鍵隨時開關模組，支援「終端機內建編輯器 + 外部編輯器」雙模式修改。
- **創作無審查與破甲擴充**：內建**身份定義破甲開關**（`/setting` 一鍵切換 `identity.json` 擴充介面）與獨立無審查創作模組（`/prompt` 按需勾選），並為子代理單獨預留 `subagent-identity.json` 擴充介面——打破莫名其妙的道德說教與題材束縛，徹底釋放成年人的虛構創作想像力。
- **閒聊也懂分寸**：日常閒聊會跟著你的節奏走，不強行拉回工作、不說教、不硬寫議論文收尾。

---

### 2. 母語思維鏈 + `/think-clean` 守護「母語的貞潔」

> [!TIP]
> **重度 AI 寫小說最重要的實戰真相**：AI 寫中文小說，**必須用母語思維鏈**！如果模型用英文思考再吐出中文，本質上就是生硬機翻——翻譯腔爆表、AI 味極濃又狗屁不通。

Yoop 做了獨家雙保險：
1. **思維鏈母語指定模組**：支援 **17 種語言**（簡中／繁中／日／英／韓／藏／蒙／維等），要求模型在思考階段就用對應的母語推演語感、節奏與對白。
2. **`/think-clean` 原生思維鏈潔淨**：連寫幾輪後，雜亂的歷史推理會悄悄拖垮後文的「人味」。`/think-clean`（支援 `/think-clean [n]` 清洗最近 n 輪、`/think-clean --strip` 清空，以及每輪寫完自動阻塞清洗）能在**不破壞對話脈絡**的前提下洗淨垃圾推理上下文，並嚴格鎖定你的母語——**守住母語的貞潔，絕不讓半句雜亂翻譯腔汙染下一章**。

---

### 3. 確定性生命週期鉤子（`/hooks`）

凡是機械化的活，都交給零 token 確定性腳本，別浪費模型腦力。預設全關，在 `/hooks` 裡按需新增、空白鍵啟停、試跑除錯，支援終端機內／外部編輯 `hooks.json` 與 `.mjs` 腳本：

- **寫完正文回報字數與節奏**（`post_write` · 提醒 AI）：不會粗暴地對所有 `.md` 狂刷訊息，而是提醒 AI **自己判斷剛寫的是不是正文**（略過大綱／設定／人物卡），確定是正文再呼叫 `text_stats` 依番茄網文規則回報淨字數與段長離散度分布。
- **中文標點硬傷輕量健檢**（`post_write` · 提醒 AI）：純腳本零 token 抓出未閉合引號／括號與連續重複標點，沒有硬傷時完全靜默。
- **Git 過量未提交改動提醒**（`turn_end` · **僅提醒作者，絕不打擾 AI**）：只在改動超過門檻（預設 ≥3 檔案或 ≥80 行，可自訂）時溫和提醒你整理 commit 訊息，**絕不擅自自動 commit 製造 Git 垃圾山**。
- **寫作完成提示音／桌面通知**（`turn_end`）：掛機等長章節或子代理競稿時自動提醒。

---

### 4. 寫後分層禁詞掃描 & 番茄規則字數節奏健檢

- **寫後分層禁詞**：不把幾百個禁詞硬塞進提示詞把模型憋出語病，而是寫完自動依 **嚴格禁止／重複禁止（≥2）／高頻禁止** 三檔掃描，支援無／提醒／退回重寫，並可一鍵掛載通用 AI 味／防魚口癖預設詞包。
- **內建 `text_stats` 工具**：依番茄網文規則統計淨字數，同時輸出段落極值、平均長度、變異數、標準差與可控區間頻率表，一眼看穿是「磚頭大段」還是「過度碎句」。

---

### 5. 護心流的並行與安全護欄

- **故事分岔與雙終端機並行**：`/branch` 從任意歷史節點無損分岔新會話；`/btw` 一鍵彈出第二個終端機並行查設定／改別章；每個會話都擁有唯一會話編號，兩個視窗的 Agent 可透過 `send_message` 互相傳話。
- **視覺化子代理競稿**：主 Agent 編排好上下文與必讀檔案清單，派子代理並行產出 2–4 版候選供你挑選；主模型／子代理模型／備用重試模型三槽獨立設定。
- **改稿零焦慮**：`@檔案名` 專案內模糊引用自動補全、停靠在輸入框上方的**紅綠行級 Diff 預覽**、三檔權限（唯讀／詢問／自主）、`/undo` 檔案級檢查點復原、**oh-my-pi 式檔案指紋鎖**（你手動改稿後，AI 絕不會無視並覆蓋）。

---

### 6. 開箱即用的內建技能（`/skills`）

遵循漸進式揭露、零外部依賴，全部按需觸發絕不搶戲：

- **Yoop 最佳實踐（`yoop-best-practices`）**：幫你打造自己的寫作工作流——核心前提是單靠 Skill 抹不掉模型的 AI 味；依手上的模型區分**副駕駛／全自動／學徒**三種模式、提示約束鬆緊、提醒文件要人工過目防屎山、區分網文靈動靈感與固定設定，並倡導像擴散模型一樣多版**抽卡**。
- **採訪式寫作（`oil-write`）**：改編自 [`oil-oil/oil-write`](https://github.com/oil-oil/oil-write)（MIT），不替作者編造觀點與橋段——每輪追問 1–2 個關鍵問題、按需記錄原話輪次（短篇在對話內走完，不硬建檔案）、先定主心骨與大綱、留白處由作者複述後再成文；同時支援**非虛構**（觀點文／教學／復盤／長貼文）與**輕量故事／章節採訪**，並聯動 `web-search` 核對一手事實。
- **拆書分析（`book-deconstruction`）**：像懂行的書友兼編輯陪你翻書——小片段直接在對話裡拆透，不硬建積灰的檔案；依書選鏡頭（通用骨架／語感與活人感 + 原文切片 + `text_stats` 呼吸量化／商業連載／短篇反轉）；只有長篇才啟用零依賴 `split-chapters.mjs` 掃索引與分批做筆記，彙整時不必重掃全書。
- **聯網搜尋（`web-search`）**：Tavily 優先、DeepSeek Search API 備援（缺少 Key 時自動提示設定，絕不瞎編結果）。
- **輕量結構健檢（`novel-structure-audit`）**：由作者掌握故事，拒絕無腦堆設定象牙塔；僅在你主動要求檢查設定／伏筆／連續性時觸發。

---

### 7. 開源、輕量、極易魔改 & 外部 Agent 協作

- **純 TypeScript 清晰三層架構**（`core → agent → ui`，零執行期第三方依賴，由腳本強制校驗單檔 ≤380 行與零 `any`），基於輕量 Pi 引擎，沒有任何黑箱。
- **支援非互動管線模式（`-p` / `--print` / `--json`）**，並內建面向外部 Agent 的標準 Skill（[`external-skill/yoop`](../../external-skill/yoop/SKILL.md)），終端機內輸入 `/agent-prompt` 即可複製一段提示詞，讓 Claude Code 等外部 Agent 直接安裝呼叫 Yoop，甚至幫你魔改 Yoop。

---

## 📋 詳細清單（點擊展開）

<details>
<summary><b>⌨️ 全部斜線指令速查（20 個核心指令）</b></summary>

| 指令 | 說明 |
|---|---|
| `/prompt` | 六層提示詞編排（身份／子代理身份／基座／主預設／模組／個人口味／單書主題／即時預覽） |
| `/hooks` | 生命週期鉤子管理（啟停／預置新增／新建／逐項修改／試跑／內外雙編 JSON 與腳本） |
| `/skills` | 技能管理與 `/skill:<名>` 直接呼叫（內建採訪式寫作、拆書、聯網搜尋、輕量結構健檢、工作流最佳實踐） |
| `/model` | 18 家廠商預設管理 + 主模型／子代理模型／備用模型三槽切換 |
| `/thinking` | 推理思考強度調整（off / minimal / low / medium / high / xhigh） |
| `/think-clean` | 潔淨歷史原生思維鏈（`/think-clean [n] [--strip]`） |
| `/mode` | 三檔權限切換（唯讀／詢問／自主） |
| `/agents` | 檢視與管理執行中的視覺化子代理 |
| `/branch` | 從歷史節點無損分岔新故事線或回退重寫 |
| `/btw` | 基於當前上下文彈出新終端機並行工作 |
| `/resume` | 恢復歷史會話 |
| `/undo` | 依檔案檢查點復原本會話內的修改 |
| `/compact` | 小說專用上下文壓縮 |
| `/retry` | 重試上次失敗請求（`/retry -f` 切換備用模型重試） |
| `/project` | 切換或新建小說專案目錄 |
| `/setting` | 全域設定（17 語種 UI、預設權限、思維鏈展開方式、破甲開關、外部編輯器等） |
| `/agent-prompt` | 一鍵生成並複製「讓外部 Agent 安裝並使用 yoop skill」提示詞 |
| `/new` / `/help` / `/quit` | 新會話／說明／離開（亦支援 `Ctrl+Q` 或空輸入 `Ctrl+D`；`Ctrl+C` 徹底解放給複製） |

</details>

<details>
<summary><b>🔌 內建 18 家模型廠商與閘道預設</b></summary>

`DeepSeek` · `MiMo (API/訂閱)` · `MiniMax (API/訂閱)` · `GLM 智譜 (API/訂閱)` · `阿里百煉 (國內/海外/訂閱)` · `Kimi (國內/海外/訂閱)` · `階躍星辰` · `OpenRouter` · `矽基流動` · `OpenCode Go / Zen` · `騰訊混元` · `Gemini API` · `火山方舟 (API/方案)` · `Ollama` · `LM Studio` · `Magpie AI 閘道` · `CCSwitch AI 閘道` · `自訂 OpenAI/Anthropic/Gemini 相容端點`

</details>

<details>
<summary><b>🌍 支援的 17 種介面與思維鏈母語</b></summary>

简体中文 (`zh-CN`) · 繁體中文 (`zh-TW`) · 日本語 (`ja`) · English (`en`) · Tiếng Việt (`vi`) · Español (`es`) · Русский (`ru`) · 한국어 (`ko`) · Bahasa Indonesia (`id`) · हिन्दी (`hi`) · བོད་ཡིག (`bo`) · Монгол (`mn`) · ئۇيغۇرچە (`ug`) · Français (`fr`) · ไทย (`th`) · Esperanto (`eo`) · Türkçe (`tr`)

</details>

<details>
<summary><b>📚 更多客製化文件與架構指南</b></summary>

- [客製化指南（提示詞／模組／禁詞／破甲擴充）](../../docs/customization.md)
- [架構與開發規範（AGENTS.md）](../../AGENTS.md)
- [面向外部 Agent 的 Yoop Skill](../../external-skill/yoop/SKILL.md)
- [更新日誌（CHANGELOG.md）](../../CHANGELOG.md)

</details>

---

## 📄 授權條款

本專案採用最新 [**MIT + No Capture License (`MITNC-1.1`)**](../../LICENSE)（`SPDX-License-Identifier: LicenseRef-MITNC-1.1`）：
- 對絕大多數個人創作者、開源社群與合規商業使用者，享有與 MIT 同等的免費使用、修改、分發與商用自由；
- 明確保留對「擷取公共知識訓練模型，卻對公眾搞不對稱封鎖／特權門控的 AI 實體」的一切權利。

---

<div align="center">

**如果 Yoop 幫你找回了寫小說的順手與心流，歡迎點一顆 ⭐ Star！**

*開啟你的 Yarn Loop。*

</div>
