---
name: web-search
description: 联网检索实时资讯、历史考据、专业设定资料与事实核验。通过环境变量自动优先使用 Tavily，其次保底使用 DeepSeek Search API；两者均缺失时明确提示并要求用户提供。
---

# Web Search（联网考据与搜索）

当写作需要核实实时资讯、历史/地理/医学/兵器/法律等考据细节，或查询外部公开资料时使用本技能。

## 搜索引擎优先级与质量说明

1. **首选：Tavily（环境变量 `TAVILY_API_KEY`）**
   - 面向 AI 检索优化的专业搜索服务，召回相关性、英文/专业信源覆盖与网页正文提取质量都明显更高。
2. **保底：DeepSeek Search API（环境变量 `DEEPSEEK_API_KEY`）**
   - 接口规范见官方文档：https://api-docs.deepseek.com/zh-cn/guides/search/
   - 端点：`POST https://api.deepseek.com/v1/tools/search`（Bearer 鉴权，文本搜索按成功请求计费，约 ¥5 / 1,000 次）。
   - **明确说明：DeepSeek 的搜索服务逊于 Tavily 或其他专业搜索服务**——在复杂查询召回、外文与小众专业资料覆盖、正文抽取干净度上均偏弱，仅适合作为没有 Tavily 时的低成本保底。

## 环境变量缺失时的强制处理

- 本技能只读取环境变量 `TAVILY_API_KEY` 与 `DEEPSEEK_API_KEY`。
- 若运行脚本返回退出码 `2`（两者均未配置）：
  1. **严禁凭记忆编造联网结果**，也不要假装已经搜过。
  2. 直接向用户说明：**尚未检测到 `TAVILY_API_KEY` 或 `DEEPSEEK_API_KEY` 环境变量**，同时告知 **DeepSeek 的搜索服务逊于 Tavily 或专业搜索服务**，建议优先提供 `TAVILY_API_KEY`（也可提供 `DEEPSEEK_API_KEY` 保底），请用户配置环境变量后再重试：
     - PowerShell：`$env:TAVILY_API_KEY = "tvly-..."` 或 `$env:DEEPSEEK_API_KEY = "sk-..."`
     - Bash / Zsh：`export TAVILY_API_KEY="tvly-..."` 或 `export DEEPSEEK_API_KEY="sk-..."`
- 若当前处于只读权限档（`readonly`）导致 `bash` 不可用，请提醒用户先通过 `/mode` 切到「允许后修改」或「自主」档。

## 调用方式

使用本技能目录下的独立脚本（零外部依赖，直接用 `node` 执行）：

```bash
# 自动选择（优先 TAVILY_API_KEY，其次 DEEPSEEK_API_KEY）
node "<本 SKILL.md 所在目录>/scripts/search.mjs" "唐代长安坊市 宵禁 制度" --count 5

# 附带网页正文抓取（考据精读时开启）
node "<本 SKILL.md 所在目录>/scripts/search.mjs" "明代锦衣卫 飞鱼服 礼制" --count 5 --content

# 指定引擎或传原始问题（DeepSeek 支持 ori_question 与高级搜索语法）
node "<本 SKILL.md 所在目录>/scripts/search.mjs" "长安坊市 site:zh.wikipedia.org lang:zh" --provider deepseek --ori-question "主角晚上在长安街头溜达会不会撞上金吾卫"

# Tavily 深度搜索 / 新闻主题
node "<本 SKILL.md 所在目录>/scripts/search.mjs" "latest quantum error correction breakthrough" --provider tavily --depth advanced --topic news
```

### DeepSeek 搜索语法提示

使用 DeepSeek Search 时，可在 query 中直接组合官方操作符：`site:`、`-site:`、`-排除词`、`"精确短语"`、`lang:zh,en`、`after:2025-01-01`、`before:2026-06-01`。

### 结果使用原则

- 优先采信高分/高权威来源（DeepSeek `rerank_score >= 1.5`、`authority >= 3`；Tavily 高 `score` 条目）。
- 将考据结论转化为小说可用细节，必要时附上来源链接供作者复核；若使用了 DeepSeek 保底搜索且结果单薄，如实告知作者可换 Tavily 复查。
