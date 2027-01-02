<div align="center">

<img src="../../docs/assets/banner.svg" alt="Yoop — あなたの Yarn Loop を始めよう" width="100%" />

<p align="center">
  <a href="../../README.md">简体中文</a> ·
  <a href="README.zh-TW.md">繁體中文</a> ·
  <b>日本語</b> ·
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
[![Languages](https://img.shields.io/badge/LANGUAGES-17-6366F1?style=for-the-badge)](#%E5%AE%9F%E6%88%A6%E3%81%A7%E5%8A%B9%E3%81%8F-7-%E3%81%A4%E3%81%AE%E5%BC%B7%E3%81%BF)

<br/>

[![⚡ ワンクリック導入](https://img.shields.io/badge/%E2%9A%A1_%E3%83%AF%E3%83%B3%E3%82%AF%E3%83%AA%E3%83%83%E3%82%AF%E5%B0%8E%E5%85%A5-F59E0B?style=for-the-badge&logoColor=black)](#-%E3%83%AF%E3%83%B3%E3%82%AF%E3%83%AA%E3%83%83%E3%82%AF%E5%B0%8E%E5%85%A5)
[![🔥 なぜ Yoop なのか](https://img.shields.io/badge/%F0%9F%94%A5_%E3%81%AA%E3%81%9C_Yoop_%E3%81%AA%E3%81%AE%E3%81%8B-18181B?style=for-the-badge)](#-%E3%81%AA%E3%81%9C-yoop-%E3%81%AA%E3%81%AE%E3%81%8B)
[![🧱 6層プロンプト](https://img.shields.io/badge/%F0%9F%A7%B1_6%E5%B1%A4%E3%83%97%E3%83%AD%E3%83%B3%E3%83%97%E3%83%88-18181B?style=for-the-badge)](#1-6%E5%B1%A4%E3%83%AC%E3%82%B4%E5%BC%8F%E3%83%9B%E3%83%83%E3%83%88%E3%83%AA%E3%83%AD%E3%83%BC%E3%83%89%E3%83%97%E3%83%AD%E3%83%B3%E3%83%97%E3%83%88prompt)
[![🧠 母語思考チェーン](https://img.shields.io/badge/%F0%9F%A7%A0_%E6%AF%8D%E8%AA%9E%E6%80%9D%E8%80%83%E3%83%81%E3%82%A7%E3%83%BC%E3%83%B3-18181B?style=for-the-badge)](#2-%E6%AF%8D%E8%AA%9E%E6%80%9D%E8%80%83%E3%83%81%E3%82%A7%E3%83%BC%E3%83%B3--think-clean-%E3%81%A7%E6%AF%8D%E8%AA%9E%E3%81%AE%E7%B4%94%E6%BD%94%E3%82%92%E5%AE%88%E3%82%8B)
[![🪝 Hooks フック](https://img.shields.io/badge/%F0%9F%AA%9D_Hooks_%E3%83%95%E3%83%83%E3%82%AF-18181B?style=for-the-badge)](#3-%E6%B1%BA%E5%AE%9A%E8%AB%96%E7%9A%84%E3%83%A9%E3%82%A4%E3%83%95%E3%82%B5%E3%82%A4%E3%82%AF%E3%83%AB%E3%83%95%E3%83%83%E3%82%AFhooks)
[![📦 Release v1.1.1](https://img.shields.io/badge/%F0%9F%93%A6_Release_v1.1.1-DC2626?style=for-the-badge)](https://github.com/Yabuki0707/Yoop/releases/tag/v1.1.1)

<br/>

> **自由な創作者のための独立型ターミナル執筆エージェント。**
> **お役所的な承認フローも、コンテキストを食い潰す設定の虫も、無検閲の去勢や道徳的な説教もなし——十年かけて文章力を磨かなくても、頭の中の夢とアイデアを最高の作品へと磨き上げられます。**

</div>

---

## 🔥 なぜ Yoop なのか？

AI で小説を何十万字も書いてみると、世の中のツールの大半が 2 つの袋小路に入り込んでいることに気づきます：

| 観点 | 商用 AI 執筆サイト（量産型テンプレ工場） | 重量級 OSS 小説パイプライン（OA 稟議フロー） | **Yoop（YarnLoop）** |
|---|---|---|---|
| **創作フロー** | 何百もの「黄金の三章」テンプレを当てはめ、レトルト文章を大量生産 | 「9 段階のゲート承認・未承認なら次の工程へ進めない」を強制 | **強制フローゼロ**：ジャンルや規模に合わせて自由に組み立て |
| **設定とコンテキスト** | サイト側のブラックボックス切り詰め、長編で記憶喪失 | 本文を書く前から世界観バイブル／キャラ契約／状態 DB を強要、**設定の虫がコンテキストを食い潰す** | **物語を握るのは作者**。必要なときに軽量な設定だけを育て、象牙の塔を拒否 |
| **プロンプト透明性** | 完全なブラックボックス。裏側のモデルすら非公開 | 数千字のガチガチ規約をパイプラインに溶接、改造が極めて困難 | **6 層レゴ式 JSON/MD ホットリロード**。一字も隠さずリアルタイムプレビュー |
| **創作の自由度** | 厳しい検閲＋すぐ説教して執筆拒否 | 単一のホストと重い依存関係に縛られる | **無検閲・リミッター解除拡張スイッチ対応**（`/setting`＋モジュールを任意有効化）、創作権を作者へ返す |
| **文体と「人間味」** | 濃い翻訳調と AI 臭さ | 禁止語をプロンプトに詰め込みすぎて不自然な日本語・中国語を出力 | **17 言語の母語思考チェーン＋`/think-clean` 浄化**＋**執筆後の階層別禁止語スキャン** |
| **オープン性と改造** | クローズドソースで二重課金（月額＋コイン） | 重量級ホストに寄生しており二次開発が困難 | **オープンソース（MITNC-1.1）＋軽量 Pi エンジン基盤**。純 TS で改造しやすく、外部 Skill で AI に Yoop 自体を改造させることも可能 |

> [!IMPORTANT]
> **Yoop は「全自動で何も考えず量産するマシン」のための道具ではありません。**
> 私たちの信念はただ一言：**創作者のフロー状態——インスピレーションと物語の Yarn Loop を守ること。** 使い勝手の良いブロックは渡しますが、硬直したルールであなたの創作の自由を縛ることは絶対にしません。

---

## ⚡ ワンクリック導入

> 動作要件：**Node.js >= 22.19**（スクリプトが自動検知し、基盤の Pi エンジン `@earendil-works/pi-coding-agent` も自動インストールします）。
>
> インストーラー（`install.ps1` / `install.sh`）と初回起動時の設定はシステム言語を自動検出し、内蔵 17 言語に自動マッチします（未対応言語は `zh-CN` にフォールバック）。

### Windows（推奨・PowerShell 1 行で完了、管理者権限不要）

```powershell
irm https://raw.githubusercontent.com/Yabuki0707/Yoop/main/install.ps1 | iex
```

### macOS / Linux（1 行で完了）

```bash
curl -fsSL https://raw.githubusercontent.com/Yabuki0707/Yoop/main/install.sh | bash
```

### コマンドラインに不慣れな方は Release の ZIP をどうぞ

[**Releases v1.1.1**](https://github.com/Yabuki0707/Yoop/releases/tag/v1.1.1) から `yoop-v1.1.1.zip` をダウンロードして展開し、中の **`双击安装-Windows.cmd`** をダブルクリックするだけでインストールできます。

### 開発者向け／ソースコードからカスタマイズ導入

```bash
git clone https://github.com/Yabuki0707/Yoop.git
cd Yoop
npm install -g @earendil-works/pi-coding-agent
npm install && npm run build && npm link
yoop
```

---

## 実戦で効く 7 つの強み

### 1. 6層レゴ式ホットリロードプロンプト（`/prompt`）

すべてのルールを独立した JSON / Markdown ファイルに分離。編集すると再起動なしで即時反映され、最終結合後のシステムプロンプトをいつでもワンクリックで確認できます：

```mermaid
flowchart LR
    L1["1. アイデンティティ定義<br/>identity.json<br/>（無検閲解除スイッチ／サブエージェント個別定義含む）"]
    L2["2. 標準執筆ベース<br/>craft-base.json<br/>（必要時のみマウント、自由プリセットを束縛しない）"]
    L3["3. メインスタイルプリセット<br/>テンプレ構文対策／脱・文学気取り／シンプル自由..."]
    L4["4. 切替式モジュールブロック<br/>母語思考チェーン／人間味／解除／禁止語／複数案競作"]
    L5["5. グローバル個人の好み<br/>~/.yoop/prompts/taste.md"]
    L6["6. 作品ごとのテーマ設定<br/>&lt;プロジェクト&gt;/.yoop/theme.md"]

    L1 --> L2 --> L3 --> L4 --> L5 --> L6
```

- **状況に合わせて組み立て**：スペースキーでモジュールを即座に ON/OFF。「ターミナル内エディタ＋外部エディタ」のデュアル編集に対応。
- **無検閲創作とリミッター解除拡張**：**アイデンティティ定義のリミッター解除スイッチ**（`/setting` から `identity.json` 拡張インターフェースをワンクリック切替）と独立した無検閲創作モジュール（`/prompt` で任意選択）を内蔵。さらにサブエージェント専用の `subagent-identity.json` 拡張枠も確保し、見当違いの道徳的説教やジャンルの縛りを打破して、大人のフィクション創作の想像力を解き放ちます。
- **雑談の距離感も心得ている**：日常の雑談はあなたのペースに合わせ、無理に作業へ引き戻したり、説教したり、論説文みたいな結びをつけたりしません。

---

### 2. 母語思考チェーン + `/think-clean` で「母語の純潔」を守る

> [!TIP]
> **ヘビーな AI 小説執筆でもっとも重要な真実**：AI に母語で小説を書かせるなら、**思考チェーンも母語でなければなりません**！ 英語で考えてから日本語や中国語を出力させると、本質的には硬い機械翻訳になり、翻訳調と AI 臭さが全開で意味の通らない文章になります。

Yoop は独自の二重ガードを備えています：
1. **思考チェーン母語指定モジュール**：**17 言語**（簡体字／繁体字／日本語／英語／韓国語／チベット語／モンゴル語／ウイグル語など）に対応し、思考段階から対象母語で語感・リズム・セリフを組み立てさせます。
2. **`/think-clean` ネイティブ思考チェーン浄化**：何ターンも書き続けると、雑多な過去の推論履歴がじわじわと後続の「人間味」を削ります。`/think-clean`（直近 n ターンを洗う `/think-clean [n]`、完全消去の `--strip`、毎ターン執筆後の自動ブロッキング浄化に対応）が、**会話の流れを壊さずに**不要な推論コンテキストだけを洗い流し、母語を厳格にロック——**母語の純潔を守り、半句たりとも翻訳調のゴミで次の章を汚しません**。

---

### 3. 決定論的ライフサイクルフック（`/hooks`）

機械的な作業はすべてゼロトークンの決定論的スクリプトに任せ、モデルの頭を使わせません。デフォルトはすべて OFF。`/hooks` から必要なものだけ追加し、スペースで ON/OFF、テスト実行とデバッグ、`hooks.json` や `.mjs` スクリプトのターミナル内／外部編集が可能です：

- **執筆後の本文文字数＆リズム報告**（`post_write`・AI へ通知）：すべての `.md` に無差別に反応するのではなく、AI 自身に**今書いたのが本文かどうか判定**させ（プロット／設定／キャラカードはスキップ）、本文なら `text_stats` を呼び出して番茄小説ルールで正味文字数と段落長の標準偏差分布を報告させます。
- **中国語句読点ミス軽量チェック**（`post_write`・AI へ通知）：純スクリプト・ゼロトークンで閉じ忘れの引用符／括弧と連続重複句読点を検出。問題なければ完全サイレント。
- **Git の大量未コミット変更通知**（`turn_end`・**作者のみ通知、AI は邪魔しない**）：変更がしきい値（デフォルト ≥3 ファイルまたは ≥80 行、カスタム可）を超えたときだけ優しくコミットメッセージの整理を促します。**勝手に自動 commit して Git 履歴をゴミ山にすることは絶対にしません**。
- **執筆完了サウンド／デスクトップ通知**（`turn_end`）：長文の生成やサブエージェントの競作を放置待ちしているときに自動通知します。

---

### 4. 執筆後の階層別禁止語スキャン & 番茄ルール文字数リズム診断

- **執筆後の階層別禁止語**：何百もの禁止語をプロンプトに無理やり詰め込んで不自然な文章にするのではなく、執筆後に **厳格禁止／重複禁止（≥2）／高頻度禁止** の 3 段階で自動スキャン。動作は「なし／警告／差し戻し再執筆」から選べ、汎用 AI 臭さ・テンプレ口癖プリセットのワンクリック装着にも対応。
- **内蔵 `text_stats` ツール**：番茄ウェブ小説ルールで正味文字数を集計し、同時に段落の最大／最小長、平均、分散、標準偏差、区間ごとの頻度表を出力。「壁のような長段落」か「細切れすぎる短文」かが一目でわかります。

---

### 5. フローを守る並列作業と安全ガード

- **物語の分岐とデュアルターミナル並列**：`/branch` で過去の任意の地点から無損失で新セッションに分岐。`/btw` で 2 つ目のターミナルをワンクリック起動し、別章の編集や設定確認を並列実行できます。各セッションは固有のセッション ID を持ち、2 つのウィンドウのエージェント同士が `send_message` でメッセージをやり取りできます。
- **可視化サブエージェント競作**：メインエージェントがコンテキストと必読ファイル一覧を整理し、サブエージェントを並列起動して 2〜4 案の候補を作成して選ばせます。メイン／サブエージェント／フォールバック再試行の 3 スロットを独立設定可能。
- **推敲の不安ゼロ**：`@ファイル名` によるプロジェクト内あいまい参照補完、入力欄の上にドッキングする**赤緑の行単位 Diff プレビュー**、3 段階権限（読み取り専用／確認／自律）、`/undo` ファイル単位チェックポイント巻き戻し、**oh-my-pi 式ファイル指紋ロック**（手動修正した原稿を AI が無視して上書きするのを防ぎます）。

---

### 6. すぐ使える内蔵スキル（`/skills`）

段階的開示・外部依存ゼロで、すべて必要なときだけ発動し邪魔をしません：

- **Yoop ベストプラクティス（`yoop-best-practices`）**：あなた自身の執筆ワークフロー設計を支援。大前提として Skill だけではモデルの AI 臭さは消えないことを踏まえ、手持ちのモデルに応じた**副操縦士／全自動／見習い**の 3 モード、制約の緩急、ドキュメントを目視確認してゴミ山を防ぐ習慣、ウェブ小説の柔軟なひらめきと固定設定の切り分け、拡散モデルのような複数版**ガチャ（選別）**を推奨します。
- **インタビュー式執筆（`oil-write`）**：[`oil-oil/oil-write`](https://github.com/oil-oil/oil-write)（MIT）をベースに翻案。作者の代わりに意見や展開をでっち上げず、毎ターン 1〜2 個の核心的な質問で掘り下げ、必要に応じて生の回答を記録（短編は会話内で完結し、無駄なファイルを作らない）、まず軸とアウトラインを決めてから、余白を作者自身の言葉で補って本文へ仕上げます。**ノンフィクション**（意見記事／解説／振り返り／長文ポスト）と**軽量な物語・章インタビュー**の両方に対応し、`web-search` と連携して一次情報を確認します。
- **作品解剖・分析（`book-deconstruction`）**：目の肥えた本好き兼編集者のように一緒にページをめくる感覚。短い抜粋は会話の中でそのまま分解し、埃をかぶるファイルは作りません。本に合わせてレンズを選択（汎用骨格／語感と人間味＋原文スライス＋`text_stats` 呼吸リズム定量化／商業連載／短編のどんでん返し）。長編のときだけゼロ依存の `split-chapters.mjs` でインデックス走査とバッチノートを使い、総括時に全巻を再スキャンしません。
- **ウェブ検索（`web-search`）**：Tavily 優先、DeepSeek Search API フォールバック（キー未設定時は設定方法を自動案内し、でたらめな結果を捏造しません）。
- **軽量構造チェック（`novel-structure-audit`）**：物語を握るのは作者であり、思考停止で設定の象牙の塔を積むことを拒否します。設定・伏線・連続性の確認を明示的に頼んだときだけ発動します。

---

### 7. オープンソース・軽量・改造しやすい & 外部エージェント連携

- **純 TypeScript の明快な 3 層構成**（`core → agent → ui`、実行時サードパーティ依存ゼロ、スクリプトで 1 ファイル ≤380 行と `any` ゼロを強制チェック）。軽量な Pi エンジン基盤でブラックボックス一切なし。
- **非対話パイプラインモード（`-p` / `--print` / `--json`）対応**。外部エージェント向け標準 Skill（[`external-skill/yoop`](../../external-skill/yoop/SKILL.md)）も同梱しており、ターミナルで `/agent-prompt` を打つだけでプロンプトをコピーし、Claude Code などの外部エージェントに Yoop の導入・呼び出し、さらには Yoop 自体の改造まで任せられます。

---

## 📋 詳細リスト（クリックで展開）

<details>
<summary><b>⌨️ 全スラッシュコマンド早見表（20 コマンド）</b></summary>

| コマンド | 説明 |
|---|---|
| `/prompt` | 6 層プロンプト編成（アイデンティティ／サブエージェント定義／ベース／メインプリセット／モジュール／個人の好み／作品テーマ／ライブプレビュー） |
| `/hooks` | ライフサイクルフック管理（ON/OFF／プリセット追加／新規作成／項目別編集／テスト実行／JSON とスクリプトの内外デュアル編集） |
| `/skills` | スキル管理と `/skill:<名前>` 直接実行（インタビュー執筆・作品分析・ウェブ検索・軽量構造チェック・ベストプラクティス内蔵） |
| `/model` | 18 プロバイダのプリセット管理＋メイン／サブエージェント／フォールバックの 3 スロット切替 |
| `/thinking` | 推論思考レベルの調整（off / minimal / low / medium / high / xhigh） |
| `/think-clean` | 過去のネイティブ思考チェーンを浄化（`/think-clean [n] [--strip]`） |
| `/mode` | 3 段階の権限切替（読み取り専用／確認／自律） |
| `/agents` | 実行中の可視化サブエージェントを確認・管理 |
| `/branch` | 履歴ノードから無損失で新しい物語線へ分岐・巻き戻しリライト |
| `/btw` | 現在のコンテキストを引き継いで新ターミナルを開き並列作業 |
| `/resume` | 過去のセッションを復元 |
| `/undo` | ファイルチェックポイント単位でこのセッション内の変更を取り消し |
| `/compact` | 小説執筆専用のコンテキスト圧縮 |
| `/retry` | 前回の失敗リクエストを再試行（`/retry -f` でフォールバックモデルへ切替再試行） |
| `/project` | 小説プロジェクトディレクトリの切替・新規作成 |
| `/setting` | グローバル設定（17 言語 UI、デフォルト権限、思考チェーン展開方式、リミッター解除スイッチ、外部エディタなど） |
| `/agent-prompt` | 「外部エージェントに yoop skill を導入・利用させる」プロンプトをワンクリック生成＆コピー |
| `/new` / `/help` / `/quit` | 新規セッション／ヘルプ／終了（`Ctrl+Q` または空入力時の `Ctrl+D` も対応。`Ctrl+C` はコピー操作に完全解放） |

</details>

<details>
<summary><b>🔌 内蔵 18 モデルプロバイダ＆ゲートウェイプリセット</b></summary>

`DeepSeek` · `MiMo (API/サブスク)` · `MiniMax (API/サブスク)` · `GLM Zhipu (API/サブスク)` · `Alibaba Bailian (中国/海外/サブスク)` · `Kimi (中国/海外/サブスク)` · `StepFun` · `OpenRouter` · `SiliconFlow` · `OpenCode Go / Zen` · `Tencent Hunyuan` · `Gemini API` · `Volcengine Ark (API/プラン)` · `Ollama` · `LM Studio` · `Magpie AI Gateway` · `CCSwitch AI Gateway` · `カスタム OpenAI/Anthropic/Gemini 互換エンドポイント`

</details>

<details>
<summary><b>🌍 対応する 17 の UI・思考チェーン母語</b></summary>

简体中文 (`zh-CN`) · 繁體中文 (`zh-TW`) · 日本語 (`ja`) · English (`en`) · Tiếng Việt (`vi`) · Español (`es`) · Русский (`ru`) · 한국어 (`ko`) · Bahasa Indonesia (`id`) · हिन्दी (`hi`) · བོད་ཡིག (`bo`) · Монгол (`mn`) · ئۇيغۇرچە (`ug`) · Français (`fr`) · ไทย (`th`) · Esperanto (`eo`) · Türkçe (`tr`)

</details>

<details>
<summary><b>📚 カスタマイズドキュメント＆アーキテクチャガイド</b></summary>

- [カスタマイズガイド（プロンプト／モジュール／禁止語／解除拡張）](../../docs/customization.md)
- [アーキテクチャ＆開発規約（AGENTS.md）](../../AGENTS.md)
- [外部エージェント向け Yoop Skill](../../external-skill/yoop/SKILL.md)
- [変更履歴（CHANGELOG.md）](../../CHANGELOG.md)

</details>

---

## 📄 ライセンス

本プロジェクトは最新の [**MIT + No Capture License (`MITNC-1.1`)**](../../LICENSE)（`SPDX-License-Identifier: LicenseRef-MITNC-1.1`）を採用しています：
- 大多数の個人創作者、OSS コミュニティ、コンプライアンスを遵守する商用利用者は、MIT と同等の自由（無償利用・改変・再配布・商用利用）を享受できます。
- 一方で、「公開知識を吸い上げてモデルを学習させながら、一般社会には非対称な閉鎖・特権ゲートを課す AI 事業体」に対する一切の権利は明示的に留保されます。

---

<div align="center">

**Yoop で小説執筆の手触りとフローを取り戻せたら、ぜひ ⭐ Star をお願いします！**

*あなたの Yarn Loop を始めよう。*

</div>
