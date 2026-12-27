# 交互命令与卡点恢复

> 仅在通过 PTY 交互操作 Yoop 或需要排查运行卡点时读取。

## 常用斜杠命令

| 命令 | 用途 |
| --- | --- |
| `/model` | 切换主模型、默认子代理模型、备用模型、18 家厂商预设 |
| `/thinking` | 独立切换思考强度（`off`–`xhigh`） |
| `/mode` | 切换 `readonly` / `ask` / `auto` |
| `/prompt` | 切换主预设/模块，热编辑身份定义、子代理身份、基座、`taste.md`、`theme.md` |
| `/skills` / `/skill:<名> [任务]` | 管理或调用内置/项目技能（如 `web-search`、`novel-structure-audit`） |
| `/agents` | 查看/中断子代理 |
| `/resume` | 恢复历史会话（显示唯一会话号 `s-xxxxxx` 与在线状态） |
| `/branch` | 原地分叉、带摘要分叉，或导出独立新会话（当前窗口切换 / 新终端并行） |
| `/btw [问题]` | 从当前进度导出新会话并在新终端并行打开 |
| `/undo` | 按文件检查点撤回磁盘修改并刷新文件指纹 |
| `/compact [保留要求]` | 按小说交接单压缩上下文 |
| `/think-clean [n] [--strip]` | 洁净或清空历史思维链 |
| `/retry` / `/retry fallback` | 重试上次请求；`fallback` 临时切备用模型接力后切回主模型 |
| `/quit` | 退出 |

## 内置协作工具与故障处理

- **跨会话通信**：每个会话有唯一会话号（底栏与 `/resume` 可见），可用 `send_message` 给其他在线/离线会话发消息并拿到在线回执。
- **字数与段长实测**：内置 `text_stats` 工具按番茄口径统计字数与段长极值/均长/方差/频率表。
- **接口/审核报错**：先 `/retry`，仍失败则 `/retry fallback`（需在 `/model` 配好备用模型）。
- **联网考据缺 Key**：`web-search` 依赖 `TAVILY_API_KEY`（首选）或 `DEEPSEEK_API_KEY`（保底，质量弱于专业搜索）。
