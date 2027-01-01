# 项目前置配置（`<项目>/.yoop/`）

> 仅在需要通过配置文件控制 Yoop 权限、提示词预设、模块、Hooks 或编写委派简报时读取。

## 1. `<项目>/.yoop/config.json`

```json
{
  "name": "书名",
  "mainPrompt": "anti-fish-bagu",
  "modules": ["zh-punctuation", "hard-ban-words", "canon-strict"],
  "moduleOptions": {
    "hard-ban-words": {
      "injectInPrompt": false,
      "onWriteAction": "warn",
      "tierMode": "auto",
      "customWords": []
    },
    "cot-language": { "language": "zh-CN" }
  }
}
```

- **权限档位**：只认 `~/.yoop/settings.json` 的 `defaultPermission` 与启动参数（`--mode` / `/mode`），项目 `config.json` 中的 `permission` 不会被读取。
- **`onWriteAction`**：`none` / `warn`（写后提醒）/ `reject`（写后命中即打回重写）；`tierMode`：`auto` / `strict` / `repeat` / `frequent`。
- **主预设（`mainPrompt`）**：
  - `anti-fish-bagu`（防鱼八股，挂标准基座）
  - `anti-literary-fluff`（去文青风，挂标准基座）
  - `anti-defensive`（去防御龙，挂标准基座）
  - `short-spoonfeed`（短小喂饭，适合小模型 / Flash）
  - `concise-free`（简洁自由）
- **常用模块（`modules`）**：
  - `zh-punctuation`（中文符号）
  - `mobile-linebreaks`（手机分行字数规范）
  - `canon-strict`（设定与 POV 死边界）
  - `human-voice`（活人感）
  - `hold-the-weight`（稳住重头戏）
  - `cot-language`（思维链语言指定）
  - `hard-ban-words`（统一禁词中心）
  - `feiyu-tics` / `ai-slop-preset`（只读禁词预设，启用后自动并入 `hard-ban-words`）
  - `multi-draft-subagents`（主代理派 2–4 个只读子代理并行试写）

## 2. `<项目>/.yoop/theme.md` 与 `hooks.json`

- `theme.md`：放本作长期题材、基调、时代语域、人称与硬红线。
- `hooks.json`：可选生命周期钩子（`pre_tool_use`、`post_tool_use`、`post_write`、`turn_end`、`session_start`、`session_end`），`readonly` 档不执行外部命令；`pre_tool_use` 非 0 退出码可拦截本次操作。项目级 hooks 默认不加载，需用户首次在终端显式信任后才启用：

```json
{
  "hooks": [
    { "event": "post_write", "matcher": "*.md", "command": "node scripts/after-write.mjs", "timeoutMs": 10000 }
  ]
}
```

## 3. 委派任务简报模板（`<项目>/brief.md`）

```markdown
# 本次任务
- 目标：起草第 3 章（约 2500 字） / 仅给出 3 版开头候选不改原稿
- 必读文件：设定.md、大纲.md、chapters/ch02.md
- 当前状态：时间/地点/在场人物/伤势与关键物品/未回收伏笔
- 约束与禁区：视角人物、节奏要求、禁止剧透或禁写桥段
- 输出路径：chapters/ch03.md（或仅在回复中给出候选）
```
