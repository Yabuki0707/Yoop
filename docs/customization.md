# 配置、提示词、Skills 与厂商定制（customization.md）

绝大多数个性化需求都通过**热加载文件**完成，无需修改源码或重启 Yoop。

## 1. 配置文件路径总览

| 用途 | 路径 | 生效范围 |
| --- | --- | --- |
| 全局设置 | `~/.yoop/settings.json` | 全局 |
| 主 / 子代理身份 | `~/.yoop/prompts/identity.json` / `subagent-identity.json` | 热加载（含无审查破甲字段） |
| 标准写作基座 | `~/.yoop/prompts/craft-base.json` | 热加载（按 `useBase` 挂载） |
| 主系统提示词预设 | `~/.yoop/prompts/main/*.json` | 热加载 |
| 系统提示词模块 | `~/.yoop/prompts/modules/*.json` | 热加载 |
| 个人喜好提示词 | `~/.yoop/prompts/taste.md` | 全局常驻 |
| 主题提示词 | `<项目>/.yoop/theme.md` | 单项目 |
| 项目配置 | `<项目>/.yoop/config.json` | 单项目 |
| 全局 / 项目 Hooks | `~/.yoop/hooks.json` / `<项目>/.yoop/hooks.json` | 全局 / 单项目（项目 hooks 需显式信任后加载） |
| 预置 Hook 脚本 | `~/.yoop/hook-scripts/*.mjs` | 全局（支持自由编辑） |
| 厂商与 API 配置 | `~/.yoop/agent/providers.json` | 全局（勿写 `~/.pi/agent/`） |
| 全局 Skills | `~/.yoop/skills/` | 全局（含默认初始技能释放副本） |
| 项目 Skills | `<项目>/.yoop/skills/` | 单项目（优先级最高） |
| 共享 Skills（只读） | `~/.agents/skills/` | 只读扫描，绝不写入 |

## 2. 核心 JSON Schema

### 主预设 `~/.yoop/prompts/main/<id>.json`

内置 5 套：`anti-fish-bagu`、`short-spoonfeed`、`concise-free`、`anti-literary-fluff`、`anti-defensive`。

```json
{
  "id": "my-style",
  "label": "自定义主预设",
  "description": "适用模型与风格简介",
  "order": 99,
  "content": "直接注入系统提示词的正文"
}
```

### 普通模块 `~/.yoop/prompts/modules/<id>.json`

内置普通模块：`zh-punctuation`、`mobile-linebreaks`、`canon-strict`、`cot-language`、`multi-draft-subagents`、`human-voice`、`hold-the-weight`、`jailbreak`（无审查破甲创作模块）。

```json
{
  "id": "my-mod",
  "label": "自定义模块",
  "summary": "仅在 UI 展示，不会注入系统提示词",
  "order": 99,
  "editable": true,
  "type": "prompt",
  "content": "启用后注入系统提示词的正文"
}
```

### 统一禁词中心与只读预设

- 统一入口：`hard-ban-words.json`（`type: "ban-words"`，`content` 中用 `{{banWordsList}}` 占位）。
- 快捷预设：`feiyu-tics.json`、`ai-slop-preset.json`（`type: "ban-words-preset"`、`editable: false`、`target: "hard-ban-words"`）。启用后只向 `hard-ban-words` 去重合并词表，**不会**单独注入系统提示词。

### 项目配置 `<项目>/.yoop/config.json`

```json
{
  "name": "书名",
  "createdAt": "2026-12-27T00:00:00.000Z",
  "mainPrompt": "anti-fish-bagu",
  "modules": ["zh-punctuation", "hard-ban-words"],
  "moduleOptions": {
    "hard-ban-words": {
      "injectInPrompt": true,
      "onWriteAction": "warn",
      "customWords": ["示例禁词"]
    },
    "cot-language": {
      "language": "zh-CN"
    }
  }
}
```

`onWriteAction` 取值：`"none"` / `"warn"` / `"reject"`。权限档位只认 `~/.yoop/settings.json` 的 `defaultPermission` 与启动参数/`/mode`，项目 `config.json` 中的 `permission` 不会被读取。

### 全局设置 `~/.yoop/settings.json`

常用字段：`uiLanguage`（17 语言代码）、`defaultCotLanguage`、`defaultMainPrompt`、`defaultModules`、`defaultPermission`（`readonly` / `ask` / `auto`）、`defaultProvider`、`defaultModel`、`subagentProvider`、`subagentModel`、`fallbackProvider`、`fallbackModel`、`disabledSkills`、`defaultThinkingLevel`、`externalEditor`、`identityArmorBreak`（身份定义破甲：开启时主代理身份改用 `identity.json` 的 `armorBreakContent`，子代理身份改用 `subagent-identity.json` 的 `armorBreakContent`（为空则回退 `content`））。

### 厂商配置 `~/.yoop/agent/providers.json`

JSON 数组，每项符合 `ConfiguredProvider`：

- `id` / `presetId` / `name` / `api`（`openai-completions` | `openai-responses` | `anthropic-messages` | `google-generative-ai`）
- `baseUrl` / `apiKey` / `enabled`
- `models`: `[{ id, name?, reasoning?, contextWindow?, maxTokens?, input? }]`
- 可选：`piBuiltinId`、`headers`、`thinkingFormat`

内置 18 组厂商预设见仓库 `data/providers.json`：`deepseek`、`mimo`、`minimax`、`glm`、`bailian`、`kimi`、`stepfun`、`openrouter`、`siliconflow`、`opencode`、`tencent`、`gemini`、`volcengine`、`ollama`、`lmstudio`、`magpie`、`ccswitch`、`custom`。

## 3. Skills 机制与默认初始技能

- 发现优先级（同名覆盖）：`<项目>/.yoop/skills/` > `~/.yoop/skills/` > `~/.agents/skills/`（共享目录只读）。
- 权限边界：`read` 允许读取上述 3 个技能目录（包括 `readonly` 档）；`write`/`edit` 依然严格锁定在项目目录内。
- **默认初始技能**：仓库 `data/skills/` 下存放随包分发的 5 个默认初始技能：`book-deconstruction`（拆书分析）、`novel-structure-audit`（轻量结构检验）、`oil-write`（采访式写作）、`web-search`（联网考据）、`yoop-best-practices`（工作流最佳实践）。启动时 `ensureDefaultSkills()` 按 seed 状态同步到 `~/.yoop/skills/`：缺失则释放，未被用户改过的文件随版本更新，改过的文件保留并提示；不写入 `~/.agents/skills/`。
- `SKILL.md` 必须包含 YAML frontmatter（至少含 `name` 与 `description`）；若某个技能不想自动注入系统提示词，可设置 `disable-model-invocation: true`。

## 4. Hooks 生命周期钩子（`/hooks`）

- 支持 6 种事件：`pre_tool_use`（非 0 退出码硬拦截）、`post_tool_use`、`post_write`（输出附在工具返回里提醒 AI）、`turn_end`、`session_start`、`session_end`（仅在终端提醒用户，不发给 AI）。
- 支持在 `/hooks` 菜单里按项目/全局启停、增删改、试跑，以及终端内/外部编辑器双编 `hooks.json` 与 `~/.yoop/hook-scripts/*.mjs` 预置脚本。
- 内置 4 个默认关闭的预置：`post-write-stats-prompt`（写后提示 AI 识别正文并调 `text_stats` 报字数节奏）、`post-write-punctuation-check`（中文标点硬伤体检）、`turn-end-git-reminder`（Git 过量改动仅提醒作者）、`turn-end-notify`（写作完成响铃/桌面通知）。
