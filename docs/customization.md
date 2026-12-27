# 配置、提示词、Skills 与厂商定制（customization.md）

绝大多数个性化需求都通过**热加载文件**完成，无需修改源码或重启 Yoop。

## 1. 配置文件路径总览

| 用途 | 路径 | 生效范围 |
| --- | --- | --- |
| 全局设置 | `~/.yoop/settings.json` | 全局 |
| 主系统提示词预设 | `~/.yoop/prompts/main/*.json` | 热加载 |
| 系统提示词模块 | `~/.yoop/prompts/modules/*.json` | 热加载 |
| 个人喜好提示词 | `~/.yoop/prompts/taste.md` | 全局常驻 |
| 主题提示词 | `<项目>/.yoop/theme.md` | 单项目 |
| 项目配置 | `<项目>/.yoop/config.json` | 单项目 |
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

内置普通模块：`zh-punctuation`、`mobile-linebreaks`、`canon-strict`、`cot-language`、`multi-draft-subagents`。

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
  "permission": "ask",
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

`onWriteAction` 取值：`"none"` / `"warn"` / `"reject"`。

### 全局设置 `~/.yoop/settings.json`

常用字段：`uiLanguage`（17 语言代码）、`defaultCotLanguage`、`defaultMainPrompt`、`defaultModules`、`defaultPermission`（`readonly` / `ask` / `auto`）、`defaultProvider`、`defaultModel`、`subagentProvider`、`subagentModel`、`fallbackProvider`、`fallbackModel`、`disabledSkills`、`defaultThinkingLevel`、`externalEditor`、`identityArmorBreak`（身份定义破甲：开启时身份定义改用 `identity.json` 的 `armorBreakContent`）。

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
- **默认初始技能**：仓库 `data/skills/` 下存放随包分发的默认初始技能（当前仅 `web-search`，面向 Yoop 自身联网考据）。启动时 `ensureDefaultSkills()` 仅在 `~/.yoop/skills/` **缺失对应文件时**复制，不覆盖用户已有修改，也不写入 `~/.agents/skills/`。
- `SKILL.md` 必须包含 YAML frontmatter（至少含 `name` 与 `description`）；若某个技能不想自动注入系统提示词，可设置 `disable-model-invocation: true`。
