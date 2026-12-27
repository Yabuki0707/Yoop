# Tavily 与 DeepSeek 检索最佳实践与高级参数

> 仅在默认初搜召回不够、需要精读正文、限定信源/时间窗，或精调 Tavily / DeepSeek 参数时读取。

## 目录
- [一、Tavily 官方最佳实践](#一tavily-官方最佳实践)
- [二、两步法精读（Search → 控分 → Extract）](#二两步法精读search--控分--extract)
- [三、DeepSeek Search 保底最佳实践](#三deepseek-search-保底最佳实践)
- [四、常见考据场景命令模板](#四常见考据场景命令模板)

---

## 一、Tavily 官方最佳实践

1. **查询词短而准（< 400 字）**：把搜索词当「搜索引擎关键词」，不要把整段小说剧情或长 prompt 原样塞进去；涉及多个独立问题时拆成多条子查询分别检索，比一条混杂长查询精准得多。
2. **按场景选 `--depth`**：
   - `basic`（默认，1 credit）：常规历史/常识/公开资料核验，快且够用。
   - `advanced`（2 credits）：冷门专业考据（古制、医学、兵器、法律、外文资料）或首次召回偏泛时开启，配合 `--chunks-per-source 1..3` 只拉最相关的 500–800 字分段，避免整页灌入撑爆上下文。
3. **主动过滤域名提升信源质量**：
   - `--include-domains`：把考据锁定在权威来源（如 `zh.wikipedia.org,baike.baidu.com,gov.cn,arxiv.org,pubmed.ncbi.nlm.nih.gov`）。
   - `--exclude-domains`：屏蔽营销号、内容农场或无关聚合站。
4. **合理用时间过滤**：
   - 查近期资讯/政策/新发布用 `--topic news --time-range week` 或 `--from 2026-01-01 --to 2026-12-31`。
   - **避坑**：查历史考据或长期更新页（页面元数据发布时间较早）时，**不要**设 `--time-range`，否则会误过滤权威长青资料。
5. **用 `score` 门槛去噪**：
   - 每条结果都带相关度 `score`（0–1）；建议加 `--min-score 0.5` 直接剔除低相关噪声，防止把弱关联内容混进正文导致幻觉。

---

## 二、两步法精读（Search → 控分 → Extract）

不要每次搜索都无脑加 `--content`（一次拉 5–10 篇完整网页极易污染上下文）。推荐官方两步流：

```bash
# 第 1 步：只拉摘要与 score，并过滤低分结果
node "<SKILL目录>/scripts/search.mjs" "唐代长安坊市 宵禁 金吾卫" --depth advanced --chunks-per-source 2 --min-score 0.5

# 第 2 步：挑 1–3 个高分权威 URL，用 Tavily Extract 定向抽取相关段落
node "<SKILL目录>/scripts/search.mjs" "宵禁时间 犯夜处罚 巡街流程" --extract "https://example.com/a,https://example.com/b" --chunks-per-source 3
```

---

## 三、DeepSeek Search 保底最佳实践

- 官方端点：`POST https://api.deepseek.com/v1/tools/search`（Bearer 鉴权，文本搜索约 ¥5 / 1,000 次）。
- **善用 `--ori-question`**：主 query 保持简短关键词，用 `--ori-question` 传入具体写作背景，帮 DeepSeek 做重排。
- **官方查询操作符**（可直接写在 query 中）：
  - `site:zh.wikipedia.org` / `-site:example.com`（域名包含/排除）
  - `"精确短语"` / `-排除词`
  - `lang:zh,en`（语言筛选）
  - `after:2025-01-01` / `before:2026-06-01`（日期范围）
- **结果防踩坑**：优先看 `rerank_score >= 1.5`、`authority >= 3` 的条目；但 DeepSeek 的 `authority` 按主域名评定，偶发会放行权威域名下的水帖，务必看清标题与正文再采信；结果单薄时如实提醒作者可配置 `TAVILY_API_KEY` 复查。

---

## 四、常见考据场景命令模板

```bash
# 1. 历史/民俗考据（锁定百科与学术域 + advanced 分块）
node "<SKILL目录>/scripts/search.mjs" "明代锦衣卫 飞鱼服 赐服制度" --depth advanced --chunks-per-source 2 --include-domains "zh.wikipedia.org,dpm.org.cn" --min-score 0.5

# 2. 近期现实题材/科技新闻（限定新闻主题与近一月）
node "<SKILL目录>/scripts/search.mjs" "中国低空经济 民航局新规 2026" --topic news --time-range month --min-score 0.5

# 3. DeepSeek 保底精确检索
node "<SKILL目录>/scripts/search.mjs" "宋代开封 瓦舍勾栏 site:zh.wikipedia.org lang:zh" --provider deepseek --ori-question "北宋东京平民晚上去瓦舍看戏需要花多少钱"
```
