---
name: web-search
description: "联网检索实时资讯、历史或专业考据资料与事实核验，通过环境变量自动优先使用 Tavily，其次保底使用 DeepSeek Search API。当写作需要查证外部事实、历史地理制度、专业设定或最新公开资料时使用；不用于本地项目文件检索或无需查证的常识问答。"
---

# Web Search（联网考据与搜索）

## 引擎优先级与缺失处理（硬约束）

1. **首选 Tavily（`TAVILY_API_KEY`）**：专业 AI 检索服务，召回与正文抽取质量更高。
2. **保底 DeepSeek Search API（`DEEPSEEK_API_KEY`）**：文档见 https://api-docs.deepseek.com/zh-cn/guides/search/ 。**DeepSeek 的搜索服务逊于 Tavily 或其他专业搜索服务**，仅作低成本保底。
3. **脚本返回退出码 `2`（两变量均未配置）时**：
   - **严禁凭记忆编造联网结果**。
   - 直接向用户说明未检测到 `TAVILY_API_KEY` 或 `DEEPSEEK_API_KEY`，告知 DeepSeek 搜索逊于 Tavily，并要求用户提供环境变量后重试（PowerShell：`$env:TAVILY_API_KEY="tvly-..."`；Bash：`export TAVILY_API_KEY="tvly-..."`）。
4. 若处于 `readonly` 档导致 `bash` 被禁，提醒用户先用 `/mode` 切到「允许后修改」或「自主」档。

## 执行脚本

```bash
# 默认自动选引擎（优先 Tavily，保底 DeepSeek）
node "<本 SKILL.md 所在目录>/scripts/search.mjs" "<查询词>" --count 5

# 考据精读时附带网页正文
node "<本 SKILL.md 所在目录>/scripts/search.mjs" "<查询词>" --count 5 --content
```

- 将考据结论转化为小说可用细节并保留来源链接；若走了 DeepSeek 保底且结果单薄，如实提示可换 Tavily 复查。
- 仅当需要手动指定引擎、开启新闻/深度模式，或使用 DeepSeek 官方查询操作符（`site:`、`after:` 等）与分数筛选时，读取 [references/query-options.md](references/query-options.md)。
