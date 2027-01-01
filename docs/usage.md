# 调用与使用指南（usage.md）

## CLI 启动参数

```bash
yoop                          # 启动并强制弹出项目选择器（不默认绑定 cwd）
yoop --project <dir>          # 直接绑定或初始化指定项目目录（无 .yoop/ 时自动创建）
yoop --session <file>         # 打开指定会话文件
yoop -v, --version            # 输出版本：yoop <version> (YarnLoop)
yoop -h, --help               # 查看命令行帮助
```

### 非交互 / 管道模式（`-p` / `--print`）

```bash
yoop --project <dir> -p "<任务说明>" --mode auto
echo "<任务说明>" | yoop --project <dir> -p --mode readonly --json
```

- `-p` / `--print` 进入单轮非交互模式，必须同时用 `--project <dir>` 指定项目目录。
- 任务文本来自 `-p "<任务>"` 或 stdin 管道（两者同时提供时按空行拼接）。
- 非交互可选参数：
  - `--mode readonly|ask|auto`：权限档位；非交互下 `ask` 不弹窗、自动拒写（`readonly` 只读；`auto` 允许项目内写与 `bash`）。
  - `--model <provider/id>`：临时指定模型。
  - `--thinking off|minimal|low|medium|high|xhigh`：临时指定思考强度。
  - `--session <file>`：在指定会话文件上继续。
  - `--json`：结果以 JSON 输出（`ok` / `sessionId` / `sessionFile` / `modelId` / `text`，失败含 `error`，可选 `warnings`）。
- 取值以 `-` 开头（如 Markdown 列表式任务）时，用 `-p="- 目标：…"` 或 `-p -- "- 目标：…"` 传入；所有 `--flag=值` 写法同样有效。
- 退出码：成功 `0`，失败 `1`。

## 环境变量

- `YOOP_HOME`：覆盖全局运行目录（默认 `~/.yoop`）。
- `YOOP_LANG`：强制界面与默认思维链语言（17 种语言代码，如 `zh-CN`、`zh-TW`、`en`、`ja`）。
- `YOOP_SHARED_SKILLS_DIR`：覆盖只读共享 Skill 目录（默认 `~/.agents/skills`）。
- `YOOP_PI_DIR`：显式指定 `@earendil-works/pi-coding-agent` 安装路径。
- `PI_CODING_AGENT_DIR`：指定 Pi 代理目录（默认 `~/.pi/agent`）；Yoop 仅在用户主动「从 Pi 导入」时只读该目录，绝不写入。
- `EDITOR`：外部编辑器（Windows 默认 `notepad`，其他系统默认 `vi`）。
- `NO_COLOR`：设置后禁用终端颜色输出。
- `YOOP_DEBUG_KEYS`：设为 `1` 时把按键调试日志追加到 `~/.yoop/key-debug.log`。
- `TAVILY_API_KEY` / `DEEPSEEK_API_KEY`：供默认初始技能 `web-search` 读取。

## 交互式斜杠命令（共 20 个，另有 `/skill:<名称>`）

| 命令 | 作用 |
| --- | --- |
| `/model` | 三槽位模型选择（主 Agent / 默认子代理 / 备用模型）+ 18 家厂商预设管理 + 从 Pi 导入 |
| `/thinking` | 独立切换思考强度（`off` / `minimal` / `low` / `medium` / `high` / `xhigh`） |
| `/mode` | 切换权限档位：`readonly`（只读）、`ask`（允许后修改，默认）、`auto`（自主） |
| `/prompt` | 主预设、热加载模块、全局个人提示词 `taste.md`、项目主题提示词 `theme.md`、系统提示词预览 |
| `/skills` | 管理已发现 Skills（`Space` 开关、`Enter` 详情/查看/编辑/调用） |
| `/skill:<名称> [任务]` | 直接调用指定 Skill（如 `/skill:web-search 查唐代坊市宵禁`） |
| `/hooks` | 生命周期钩子管理（启停 / 预置添加 / 新建 / 逐项修改 / 试跑 / 内外双编 JSON 与脚本） |
| `/agents` | 查看运行中/已完成子代理、清空或中断全部 |
| `/resume` | 恢复当前项目历史会话（显示会话号与在线状态） |
| `/branch` | 从历史提问节点分叉重写（直接分叉 / 保留小说交接单摘要后分叉） |
| `/btw [问题]` | 从当前上下文导出旁路会话并在新终端并行打开 |
| `/undo` | 按文件检查点撤回本会话内的修改 |
| `/compact [要求]` | 按小说交接单压缩上下文（硬事实、场景物理状态、伏笔、视角约束、待写目标） |
| `/think-clean [n] [--strip]` | 洁净历史原生思维链（洗最近 n 轮或 `--strip` 清空） |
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

- `<项目>/.yoop/config.json`：项目名、主预设、启用模块与模块选项（权限档位不读项目配置，只认 `~/.yoop/settings.json` 与启动参数）。
- `<项目>/.yoop/theme.md`：本作主题提示词（仅对本项目生效）。
- `<项目>/.yoop/skills/`：项目级 Skills（优先级最高）。
- `<项目>/.yoop/hooks.json`：项目级 Hooks（默认不加载；首次打开项目时需显式信任后才启用，信任状态记在 `~/.yoop/trusted-projects.json`）。
- `<项目>/.yoop/checkpoints.json`：`/undo` 文件级检查点（受总字节预算与淘汰策略约束）。
