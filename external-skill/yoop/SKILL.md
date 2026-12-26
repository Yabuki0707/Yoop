---
name: yoop
description: 调用 Yoop（YarnLoop）终端写作 Agent，或通过项目目录将写作任务委派给 Yoop。当用户要求启动 Yoop、使用 Yoop 起草/续写/润色小说，或验收 Yoop 产出时使用。
---

# Yoop（YarnLoop）

## 启动

```bash
yoop --project "<项目绝对路径>"
yoop
yoop -v
```

Yoop 是全屏交互式 TUI，没有 `-p` / `--print` 非交互参数。退出用 `Ctrl+Q`（或空输入框 `Ctrl+D`、`/quit`），中断用 `Esc`。

## 作为写作子代理使用

1. 在 `<项目>/` 写入任务简报（如 `brief.md`）：本场目标、必读文件清单、当前状态、落盘路径。
2. 派发执行：
   - 支持 PTY：启动 `yoop --project "<项目绝对路径>"`，就绪后发送指令（如 `按 brief.md 完成本章并落盘`），完成后发 `/quit` 或 `Ctrl+Q`。
   - 不支持 PTY：把 `brief.md` 路径、启动命令和待发送指令交给用户在终端运行。
3. 读取 `<项目>/` 中的产出文件并验收。

## 常用命令

| 命令 | 用途 |
| --- | --- |
| `/model` | 切换主模型、默认子代理模型、备用模型、厂商预设 |
| `/thinking` | 切换思考强度 |
| `/mode` | 切换权限：`readonly` / `ask` / `auto` |
| `/prompt` | 主预设、模块、个人/主题提示词 |
| `/skills` / `/skill:<名>` | 管理或调用技能 |
| `/resume` / `/branch` | 恢复历史会话 / 分叉重写 |
| `/compact [要求]` | 压缩上下文 |
| `/retry` / `/retry fallback` | 重试 / 备用模型接力 |
| `/quit` | 退出 |
