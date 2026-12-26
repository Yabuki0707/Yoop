---
name: yoop
description: 调用 Yoop（YarnLoop）终端小说写作 Agent，或通过项目目录将起草、续写、润色、试写任务委派给 Yoop。当用户要求启动 Yoop、配置写作任务、用 Yoop 产出或改写正文，或验收 Yoop 产出时使用。
---

# Yoop（YarnLoop）

## 启动与交互边界

```bash
yoop --project "<项目绝对路径>"   # 绑定或初始化项目目录（跳过选择器）
yoop                              # 启动并弹出项目选择器
yoop -v                           # 查看安装状态与版本
```

- Yoop 是全屏交互式 TUI，**没有** `-p` / `--print` 非交互参数，不要在无 TTY 管道中调用期待文本输出。
- 退出：`Ctrl+Q`、空输入框 `Ctrl+D` 或 `/quit`。
- 中断当前生成 / 取消弹窗：`Esc`。
- `Ctrl+C` 无任何绑定，PTY 自动化中不要发送 `Ctrl+C`。
- `~/.pi/agent/` 仅作只读回退，不要修改；Yoop 配置位于 `~/.yoop/`（环境变量 `YOOP_HOME` 可覆盖）与 `<项目>/.yoop/`。

## 任务前置配置（`<项目>/.yoop/`）

委派任务前，可先写入或检查以下两个文件来控制 Yoop 行为：

### `<项目>/.yoop/config.json`

```json
{
  "name": "书名",
  "permission": "ask",
  "mainPrompt": "anti-fish-bagu",
  "modules": ["zh-punctuation", "hard-ban-words", "canon-strict"],
  "moduleOptions": {
    "hard-ban-words": {
      "injectInPrompt": true,
      "onWriteAction": "warn",
      "customWords": []
    },
    "cot-language": {
      "language": "zh-CN"
    }
  }
}
```

- `permission`：`readonly`（只读评审/试写，禁写与命令）/ `ask`（默认，写改与命令前确认）/ `auto`（项目内直接写改与执行命令）。
- `onWriteAction`：`none` / `warn`（写后提醒）/ `reject`（命中即打回重写）。
- **主预设 ID（`mainPrompt`）**：
  - `anti-fish-bagu`（防鱼八股）
  - `short-spoonfeed`（短小喂饭，适合小模型 / Flash）
  - `concise-free`（简洁自由）
  - `anti-literary-fluff`（去文青风）
  - `anti-defensive`（去防御龙）
- **常用模块 ID（`modules`）**：
  - `zh-punctuation`（中文符号）
  - `mobile-linebreaks`（手机分行字数规范）
  - `canon-strict`（设定与 POV 死边界）
  - `cot-language`（思维链指定，配 `moduleOptions["cot-language"].language`）
  - `hard-ban-words`（统一禁词中心）
  - `feiyu-tics` / `ai-slop-preset`（只读禁词预设，启用后自动并入 `hard-ban-words`）
  - `multi-draft-subagents`（主代理派 2–4 个只读子代理并行试写候选稿）

### `<项目>/.yoop/theme.md`

放本作长期生效的题材、基调、时代语域、人称和硬红线，避免每次重复塞进任务简报。

## 作为写作子代理委派流程

1. **写入任务简报**：在 `<项目>/` 创建自包含简报（例如 `brief.md`）：

   ```markdown
   # 本次任务
   - 目标：起草第 3 章（约 2500 字） / 仅给出 3 版开头候选不改原稿
   - 必读文件：设定.md、大纲.md、chapters/ch02.md
   - 当前状态：时间/地点/在场人物/伤势与关键物品/未回收伏笔
   - 约束与禁区：视角人物、节奏要求、禁止剧透或禁写桥段
   - 输出路径：chapters/ch03.md（或仅在回复中给出候选）
   ```

2. **启动并派发**：
   - **支持 PTY**：启动 `yoop --project "<项目绝对路径>"`，就绪后发送 `阅读 brief.md 并按要求完成`，完成后发送 `/quit` 或 `Ctrl+Q`。
   - **不支持 PTY**：向用户说明 Yoop 无非交互模式，给出 `brief.md` 路径、启动命令 `yoop --project "<项目绝对路径>"` 及待发送指令。
3. **防并发冲突**：Yoop 内置文件指纹校验。**Yoop 运行期间不要同时修改它正在读写的目标文件**，否则会触发 `STALE` 冲突拦截。
4. **回收与验收**：Yoop 退出或落盘后，直接读取 `<项目>/` 中的产出文件，核对剧情连续性、字数、人称与约束。

## 常用命令与卡点恢复

| 命令 | 用途 |
| --- | --- |
| `/model` | 切换主模型、默认子代理模型、备用模型、18 家厂商预设 |
| `/thinking` | 独立切换思考强度（`off`–`xhigh`） |
| `/mode` | 切换 `readonly` / `ask` / `auto` |
| `/prompt` | 切换主预设、模块、编辑全局 `taste.md` 与项目 `theme.md` |
| `/skills` / `/skill:<名> [任务]` | 管理或调用 Yoop 技能（如 `/skill:web-search` 联网考据） |
| `/agents` | 查看运行中/已完成子代理、中断或清空 |
| `/resume` | 恢复本项目历史会话 |
| `/branch` | 从历史提问节点回退分叉（直接重写 / 保留旧线摘要） |
| `/compact [保留要求]` | 按小说交接单压缩上下文（底栏显示 token 占比，60% 黄 / 85% 红） |
| `/retry` / `/retry fallback` | 重试上次请求；`fallback`（或 `-f`）临时切备用模型接力后切回主模型 |
| `/quit` | 退出 |

- **内容审核/接口报错**：先试 `/retry`，仍失败则 `/retry fallback`（需已在 `/model` 配好备用模型）。
- **联网考据缺 Key**：`/skill:web-search` 依赖环境变量 `TAVILY_API_KEY`（首选）或 `DEEPSEEK_API_KEY`（保底，质量弱于专业搜索）。
- **更深配置或改源码**：定位 Yoop 安装目录（`where yoop` / `which yoop`）后查看其中的 `docs/README.md`、`docs/customization.md`、`AGENTS.md`。
