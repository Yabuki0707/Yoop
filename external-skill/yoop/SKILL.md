---
name: yoop
description: 调用 Yoop（YarnLoop）终端小说写作 Agent，或将小说起草、续写、润色与分支试写任务委派给 Yoop 作为协作子代理。当用户提到 Yoop / YarnLoop、要求启动或调用 Yoop、为写作项目准备 Yoop 交接任务，或需要借助 Yoop 完成创作落盘时使用。不负责深入修改 Yoop 源码。
---

# 调用 Yoop（YarnLoop）

Yoop（YarnLoop）是一个专用于小说与创意写作的交互式终端 Agent。本技能聚焦于**外部 Agent 如何调用 Yoop，以及如何把 Yoop 当作写作子代理来协作**。

## 关键调用前提（先确认）

- 当前 Yoop 是**全屏交互式 TUI**，**没有** `--print` / `-p` 非交互单轮退出模式。
- 不要在无 TTY 的普通管道里直接运行 `yoop` 期望拿到标准输出文本。
- 启动后使用 `Ctrl+Q`（或空输入框 `Ctrl+D`、`/quit`）退出；`Esc` 中断生成；不要发送 `Ctrl+C`（Yoop 不绑定 `Ctrl+C`）。

## 方式一：直接启动 Yoop

```bash
yoop --project "<写作项目绝对路径>"   # 跳过选择器，直接绑定/初始化该项目
yoop                                   # 启动并弹出项目选择器
yoop -v                                # 检查是否已安装及版本
```

若用户只是想自己打开 Yoop 写作，直接给出上面的 `yoop --project "<路径>"` 命令即可。

## 方式二：将 Yoop 当作写作子代理协作（推荐）

由于 Yoop 当前无非交互 CLI，外部 Agent 可通过**项目目录交接**把写作任务委派给 Yoop：

1. **准备项目与交接文件**（全部放在 `<写作项目>/` 内）：
   - 已有 `<写作项目>/.yoop/` 直接复用；没有时可直接运行一次启动命令自动初始化，或按 [references/overview.md](references/overview.md) 最小约定建立。
   - 在 `<写作项目>/` 写入一份简洁自包含的任务简报（如 `brief.md`），写明：本场目标、必须读取的文件清单、当前剧情状态、约束与期望落盘路径。
2. **派发给 Yoop 执行**：
   - 若你**支持交互式 PTY**：在 `<写作项目>` 中启动 `yoop --project "<路径>"`，等待界面就绪后输入例如 `请阅读 brief.md 并按要求完成本章起草落盘`；如需调整先发 `/mode`、`/prompt` 或 `/model`；完成后发 `/quit` 或 `Ctrl+Q` 退出。
   - 若你**不支持 PTY**：向用户说明 Yoop 暂无无头参数，给出已备好的简报路径和启动命令 `yoop --project "<路径>"`，并附上一句可直接粘贴进 Yoop 的指令（同上）。
3. **回收与验收**：
   - 读取 `<写作项目>/` 中 Yoop 产出的正文文件，检查剧情一致性、字数与约束是否达标。
   - 需要继续改写或试写另一版时，提示用户在 Yoop 里用 `/branch` 分叉重写、`/compact` 压缩小说上下文，或 `/retry fallback` 用备用模型接力。

## 常用 Yoop 内部命令速查

| 命令 | 用途 |
| --- | --- |
| `/model` | 切换主模型、默认子代理模型、备用模型或配置厂商 |
| `/thinking` | 独立调整思考强度 |
| `/mode` | 切换权限：`readonly`（只读）、`ask`（默认，改前确认）、`auto`（自动） |
| `/prompt` | 选择主预设、模块、个人/主题提示词 |
| `/skills` / `/skill:<名>` | 管理或调用 Yoop 技能（如 `web-search` 联网考据） |
| `/resume` / `/branch` | 恢复历史会话 / 从节点分叉重写 |
| `/compact [保留要求]` | 按小说交接单压缩上下文 |
| `/retry` / `/retry fallback` | 重试上次请求 / 备用模型接力 |
| `/quit` | 退出 Yoop |

## 按需延伸阅读

- 想浅层了解 Yoop 的工作原理、目录结构与数据隔离边界时，读 [references/overview.md](references/overview.md)。
- 仅当用户明确要求**深度定制配置或修改 Yoop 源码**时，再通过 `where yoop` / `which yoop` 找到 Yoop 安装目录并查阅其中的 `docs/README.md` 与 `AGENTS.md`。
