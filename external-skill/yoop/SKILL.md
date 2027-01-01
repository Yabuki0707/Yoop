---
name: yoop
description: "调用 Yoop（YarnLoop）终端小说写作 Agent，通过非交互 -p 管道模式或交互终端将起草、续写、润色、试写任务委派给 Yoop。当用户要求启动 Yoop、以 Yoop 作为写作子代理执行任务、预配置项目写作规则或验收 Yoop 产出时使用；不用于通用软件开发或修改 ~/.pi/agent/。"
---

# Yoop（YarnLoop）

## 调用方式与硬边界

```bash
# 首选：非交互 / 管道模式（适合作为写作子代理直接调用）
yoop --project "<项目绝对路径>" -p "<任务说明>" --mode auto
echo "<任务说明>" | yoop --project "<项目绝对路径>" -p --mode readonly --json

# 交互式全屏 TUI
yoop --project "<项目绝对路径>"   # 绑定或初始化项目目录
yoop -v                           # 检查安装与版本
```

- 非交互可选参数：`--mode readonly|ask|auto`（`ask` 档不弹窗，自动拒写）、`--model <provider/id>`、`--thinking off|minimal|low|medium|high|xhigh`、`--session <file>`、`--json`。
- 取值以 `-` 开头（如 Markdown 列表式任务）时，用 `-p="- 目标：…"` 或 `-p -- "- 目标：…"` 传入，避免被当成下一个参数；所有 `--flag=值` 写法同样有效。
- 交互快捷键：退出 `Ctrl+Q` / 空输入框 `Ctrl+D` / `/quit`；中断 `Esc`；**`Ctrl+C` 无绑定**，自动化时勿发 `Ctrl+C`。
- 目录边界：只读写 `~/.yoop/`（`YOOP_HOME` 可覆盖）与 `<项目>/.yoop/`，**禁止修改 `~/.pi/agent/`**。
- 防并发冲突：Yoop 内置文件指纹校验，**运行期间不要同时修改其正在读写的目标文件**（会触发 `STALE` 拦截）。

## 作为写作子代理委派流程

1. 复杂任务先在 `<项目>/brief.md` 写清目标、必读文件清单、当前剧情状态、约束与输出路径；简单任务可直接传 `-p`。
2. 执行 `yoop --project "<项目绝对路径>" -p "阅读 brief.md 并按要求完成" --mode auto`（仅需试写/评审不改文件时用 `--mode readonly`）。
3. 进程退出后，直接读取产出文件或 stdout，核对连续性、字数、人称与约束。

## 按需参考（仅在对应场景读取）

- 需要预配置 `<项目>/.yoop/config.json`（主预设、模块、禁词、权限、`theme.md` 或 `hooks.json`）时，读 [references/project-config.md](references/project-config.md)。
- 需要通过 PTY 交互操作 Yoop、使用斜杠命令或排查报错卡点时，读 [references/interactive-commands.md](references/interactive-commands.md)。
- 需要改 Yoop 源码时，先用 `where yoop` / `which yoop` 定位安装目录，再读其中的 `AGENTS.md` 与 `docs/README.md`。
