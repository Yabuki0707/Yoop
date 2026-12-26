# 调用与使用指南（usage.md）

## CLI 启动参数

```bash
yoop                  # 启动并强制弹出项目选择器（不默认绑定 cwd）
yoop --project <dir>  # 直接绑定或初始化指定项目目录（无 .yoop/ 时自动创建）
yoop -v, --version    # 输出版本：yoop 0.1.0 (YarnLoop)
yoop -h, --help       # 查看命令行帮助
```

> **外部 Agent 调用边界**：Yoop 当前是交互式全屏 TUI（`TuiAltScreen`），**没有** `--print` / `-p` 非交互单轮执行模式。外部 Agent 不要在无 TTY 管道里运行 `yoop` 期待标准输出正文；如需协同创作，请直接读写 `<项目>/` 与 `<项目>/.yoop/` 下的文件，或提示用户在终端启动 Yoop。

## 环境变量

- `YOOP_HOME`：覆盖全局运行目录（默认 `~/.yoop`）。
- `YOOP_SHARED_SKILLS_DIR`：覆盖只读共享 Skill 目录（默认 `~/.agents/skills`）。
- `YOOP_PI_DIR`：显式指定 `@earendil-works/pi-coding-agent` 安装路径。
- `EDITOR`：默认外部编辑器（Windows 默认 `notepad`，其他系统默认 `vi`）。
- `TAVILY_API_KEY` / `DEEPSEEK_API_KEY`：供默认初始技能 `web-search` 读取。

## 交互式斜杠命令

| 命令 | 作用 |
| --- | --- |
| `/model` | 三槽位模型选择（主 Agent / 默认子代理 / 备用模型）+ 18 家厂商预设管理 |
| `/thinking` | 独立切换思考强度（`off` / `minimal` / `low` / `medium` / `high` / `xhigh`） |
| `/mode` | 切换权限档位：`readonly`（只读）、`ask`（允许后修改，默认）、`auto`（自主） |
| `/prompt` | 主预设、热加载模块、全局个人提示词 `taste.md`、项目主题提示词 `theme.md`、系统提示词预览 |
| `/skills` | 管理已发现 Skills（`Space` 开关、`Enter` 详情/查看/编辑/调用） |
| `/skill:<名称> [任务]` | 直接调用指定 Skill（如 `/skill:web-search 查唐代坊市宵禁`） |
| `/agents` | 查看运行中/已完成子代理、清空或中断全部 |
| `/resume` | 恢复当前项目历史会话或开启新会话 |
| `/branch` | 从历史提问节点分叉重写（直接分叉 / 保留小说交接单摘要后分叉） |
| `/compact [要求]` | 按小说交接单压缩上下文（硬事实、场景物理状态、伏笔、视角约束、待写目标） |
| `/project` | 切换或新建项目（桌面 / 文档 / 指定目录 / 原生目录选择器） |
| `/setting` | 厂商预设、17 种界面语言、默认权限、外部编辑器、关键路径 |
| `/retry` / `/retry fallback` | 重试上次请求；带 `fallback`（或 `-f`）临时切备用模型接力，结束后必切回主模型 |
| `/agent-prompt` | 生成让外部 Agent 安装并使用 `external-skill/yoop` 的提示词 |
| `/new` | 开启全新会话 |
| `/help` / `/quit` | 查看帮助 / 退出 |

## 快捷键

- `Enter` 发送，`Shift+Enter` 换行，`↑↓` 历史，`PgUp/PgDn` 滚动
- `Ctrl+O` 展开/折叠工具调用卡片
- `Esc` 中断当前生成或取消弹窗
- `Ctrl+Q`（或空输入框 `Ctrl+D`、`/quit`）退出
- **`Ctrl+C` 不承担任何功能**（保留给系统复制，禁止重新绑定）

## 项目目录 `.yoop/`

- `<项目>/.yoop/config.json`：项目名、权限档位、主预设、启用模块与模块选项。
- `<项目>/.yoop/theme.md`：本作主题提示词（仅对本项目生效）。
- `<项目>/.yoop/skills/`：项目级 Skills（优先级最高）。
