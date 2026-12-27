#!/usr/bin/env node
import path from "node:path";
import { fileURLToPath } from "node:url";

const TAVILY_ENDPOINT = "https://api.tavily.com/search";
const TAVILY_EXTRACT_ENDPOINT = "https://api.tavily.com/extract";
const DEEPSEEK_SEARCH_ENDPOINT = "https://api.deepseek.com/v1/tools/search";
const DEEPSEEK_DOCS_URL = "https://api-docs.deepseek.com/zh-cn/guides/search/";

export const DEEPSEEK_QUALITY_NOTE =
	"[注] 当前使用 DeepSeek Search API（保底）。DeepSeek 的搜索服务在检索深度、外文/专业信源覆盖与正文提取质量上逊于 Tavily 或专业搜索服务；如需更高质量结果建议配置 TAVILY_API_KEY。";

export function buildMissingKeyMessage(requestedProvider = "auto") {
	const header =
		requestedProvider === "tavily"
			? "未检测到环境变量 TAVILY_API_KEY。"
			: requestedProvider === "deepseek"
				? "未检测到环境变量 DEEPSEEK_API_KEY。"
				: "未检测到搜索环境变量（TAVILY_API_KEY / DEEPSEEK_API_KEY 均未设置）。";
	return [
		header,
		"",
		"请要求用户提供可用的搜索 API Key（通过环境变量传入）：",
		"- 推荐提供 TAVILY_API_KEY（Tavily 专业搜索服务，召回质量与正文提取显著更好）。",
		`- 备选提供 DEEPSEEK_API_KEY（DeepSeek Search API，见 ${DEEPSEEK_DOCS_URL}）。注意：DeepSeek 的搜索服务逊于 Tavily 或其他专业搜索服务，仅建议作为保底方案。`,
		"",
		"设置方式示例：",
		'  PowerShell: $env:TAVILY_API_KEY = "tvly-..."  或  $env:DEEPSEEK_API_KEY = "sk-..."',
		'  Bash/Zsh:   export TAVILY_API_KEY="tvly-..."  或  export DEEPSEEK_API_KEY="sk-..."',
	].join("\n");
}

function splitCsv(raw) {
	return String(raw || "")
		.split(",")
		.map((s) => s.trim())
		.filter(Boolean);
}

export function parseArgs(argv) {
	const opts = {
		query: "",
		provider: "auto",
		count: 5,
		depth: "basic",
		topic: "general",
		timeRange: "",
		startDate: "",
		endDate: "",
		includeDomains: [],
		excludeDomains: [],
		chunksPerSource: 0,
		minScore: 0,
		extractUrls: [],
		needContent: false,
		oriQuestion: "",
		json: false,
		help: false,
	};
	const positional = [];

	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i];
		if (arg === "-h" || arg === "--help") {
			opts.help = true;
		} else if (arg === "--json") {
			opts.json = true;
		} else if (arg === "--content" || arg === "--need-content") {
			opts.needContent = true;
		} else if (arg === "--provider" && argv[i + 1]) {
			opts.provider = String(argv[++i]).toLowerCase();
		} else if ((arg === "--count" || arg === "-n") && argv[i + 1]) {
			const n = Number.parseInt(argv[++i], 10);
			if (Number.isFinite(n)) opts.count = Math.min(50, Math.max(1, n));
		} else if (arg === "--depth" && argv[i + 1]) {
			opts.depth = String(argv[++i]).toLowerCase();
		} else if (arg === "--topic" && argv[i + 1]) {
			opts.topic = String(argv[++i]).toLowerCase();
		} else if ((arg === "--time-range" || arg === "--time") && argv[i + 1]) {
			opts.timeRange = String(argv[++i]).toLowerCase();
		} else if (arg === "--from" && argv[i + 1]) {
			opts.startDate = String(argv[++i]).trim();
		} else if (arg === "--to" && argv[i + 1]) {
			opts.endDate = String(argv[++i]).trim();
		} else if (arg === "--include-domains" && argv[i + 1]) {
			opts.includeDomains = splitCsv(argv[++i]);
		} else if (arg === "--exclude-domains" && argv[i + 1]) {
			opts.excludeDomains = splitCsv(argv[++i]);
		} else if (arg === "--chunks-per-source" && argv[i + 1]) {
			const n = Number.parseInt(argv[++i], 10);
			if (Number.isFinite(n)) opts.chunksPerSource = Math.min(5, Math.max(1, n));
		} else if (arg === "--min-score" && argv[i + 1]) {
			const n = Number.parseFloat(argv[++i]);
			if (Number.isFinite(n)) opts.minScore = Math.min(1, Math.max(0, n));
		} else if (arg === "--extract" && argv[i + 1]) {
			opts.extractUrls = splitCsv(argv[++i]);
		} else if (arg === "--ori-question" && argv[i + 1]) {
			opts.oriQuestion = String(argv[++i]);
		} else if (!arg.startsWith("-")) {
			positional.push(arg);
		}
	}
	opts.query = positional.join(" ").trim();
	return opts;
}

export async function searchTavily({
	query,
	count,
	depth,
	topic,
	timeRange = "",
	startDate = "",
	endDate = "",
	includeDomains = [],
	excludeDomains = [],
	chunksPerSource = 0,
	needContent,
	apiKey,
	fetchImpl = fetch,
}) {
	const resolvedDepth = depth === "advanced" ? "advanced" : "basic";
	const body = {
		api_key: apiKey,
		query,
		max_results: Math.min(20, Math.max(1, count)),
		search_depth: resolvedDepth,
		topic: topic === "news" || topic === "finance" ? topic : "general",
		include_answer: true,
		include_raw_content: Boolean(needContent),
	};
	if (timeRange && ["day", "week", "month", "year"].includes(timeRange)) body.time_range = timeRange;
	if (startDate) body.start_date = startDate;
	if (endDate) body.end_date = endDate;
	if (includeDomains.length > 0) body.include_domains = includeDomains;
	if (excludeDomains.length > 0) body.exclude_domains = excludeDomains;
	if (resolvedDepth === "advanced" && chunksPerSource >= 1 && chunksPerSource <= 5) {
		body.chunks_per_source = chunksPerSource;
	}

	const res = await fetchImpl(TAVILY_ENDPOINT, {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			Authorization: `Bearer ${apiKey}`,
		},
		body: JSON.stringify(body),
	});
	const data = await res.json().catch(() => ({}));
	if (!res.ok) {
		const msg = data?.detail?.error || data?.error || data?.message || `HTTP ${res.status}`;
		throw new Error(`Tavily 搜索失败（HTTP ${res.status}）：${msg}`);
	}
	return data;
}

export async function extractTavily({ urls, query = "", chunksPerSource = 0, depth = "basic", apiKey, fetchImpl = fetch }) {
	const body = {
		api_key: apiKey,
		urls: urls.slice(0, 20),
		extract_depth: depth === "advanced" ? "advanced" : "basic",
	};
	if (query && query.trim()) body.query = query.trim();
	if (chunksPerSource >= 1 && chunksPerSource <= 5) body.chunks_per_source = chunksPerSource;

	const res = await fetchImpl(TAVILY_EXTRACT_ENDPOINT, {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			Authorization: `Bearer ${apiKey}`,
		},
		body: JSON.stringify(body),
	});
	const data = await res.json().catch(() => ({}));
	if (!res.ok) {
		const msg = data?.detail?.error || data?.error || data?.message || `HTTP ${res.status}`;
		throw new Error(`Tavily 正文提取失败（HTTP ${res.status}）：${msg}`);
	}
	return data;
}

export async function searchDeepSeek({ query, count, needContent, oriQuestion, apiKey, fetchImpl = fetch }) {
	const payload = {
		type: "text",
		query,
		count: Math.min(50, Math.max(1, count)),
		need_content: Boolean(needContent),
	};
	if (oriQuestion && oriQuestion.trim()) {
		payload.ori_question = oriQuestion.trim();
	}

	const res = await fetchImpl(DEEPSEEK_SEARCH_ENDPOINT, {
		method: "POST",
		headers: {
			Authorization: `Bearer ${apiKey}`,
			"Content-Type": "application/json",
		},
		body: JSON.stringify(payload),
	});
	const data = await res.json().catch(() => ({}));
	if (!res.ok) {
		const msg = data?.error?.message || data?.message || `HTTP ${res.status}`;
		throw new Error(`DeepSeek Search 失败（HTTP ${res.status}）：${msg}`);
	}
	return data;
}

export function formatTavilyResults(query, data, needContent, minScore = 0) {
	const lines = [`# 搜索结果（Tavily）`, `查询：${query}`, ""];
	if (data?.answer) {
		lines.push(`## 概要`, String(data.answer).trim(), "");
	}
	const rawResults = Array.isArray(data?.results) ? data.results : [];
	const results = minScore > 0 ? rawResults.filter((r) => typeof r.score !== "number" || r.score >= minScore) : rawResults;
	if (minScore > 0 && results.length < rawResults.length) {
		lines.push(`（已按 --min-score ${minScore} 过滤 ${rawResults.length - results.length} 条低相关结果）`, "");
	}
	if (results.length === 0) {
		lines.push("（无匹配结果）");
		return lines.join("\n");
	}
	results.forEach((r, idx) => {
		const score = typeof r.score === "number" ? ` · score ${r.score.toFixed(2)}` : "";
		lines.push(`### ${idx + 1}. ${r.title || "（无标题）"}${score}`);
		if (r.url) lines.push(`链接：${r.url}`);
		if (r.published_date) lines.push(`时间：${r.published_date}`);
		if (r.content) lines.push(String(r.content).trim());
		if (needContent && r.raw_content) {
			lines.push("", "正文摘录：", String(r.raw_content).trim().slice(0, 3000));
		}
		lines.push("");
	});
	return lines.join("\n").trim();
}

export function formatTavilyExtractResults(data) {
	const lines = ["# 网页正文提取（Tavily Extract）", ""];
	const results = Array.isArray(data?.results) ? data.results : [];
	const failed = Array.isArray(data?.failed_results) ? data.failed_results : [];
	if (results.length === 0) {
		lines.push("（未能提取任何正文）");
	} else {
		results.forEach((r, idx) => {
			lines.push(`## ${idx + 1}. ${r.url || "（未知链接）"}`);
			const content = String(r.raw_content || r.content || "").trim();
			lines.push(content ? content.slice(0, 6000) : "（空正文）", "");
		});
	}
	if (failed.length > 0) {
		lines.push("## 提取失败");
		for (const f of failed) lines.push(`- ${f.url || "未知"}：${f.error || "提取失败"}`);
	}
	return lines.join("\n").trim();
}

export function formatDeepSeekResults(query, data, needContent) {
	const lines = [`# 搜索结果（DeepSeek Search）`, DEEPSEEK_QUALITY_NOTE, `查询：${query}`, ""];
	const results = Array.isArray(data?.results) ? data.results : [];
	if (results.length === 0) {
		lines.push("（无匹配结果）");
		return lines.join("\n");
	}
	results.forEach((r, idx) => {
		const meta = [];
		if (r.site_name) meta.push(r.site_name);
		if (r.date) meta.push(String(r.date).slice(0, 10));
		if (typeof r.rerank_score === "number") meta.push(`score ${r.rerank_score.toFixed(2)}`);
		if (typeof r.authority === "number" && r.authority >= 0) meta.push(`权威度 ${r.authority}/4`);
		lines.push(`### ${idx + 1}. ${r.title || "（无标题）"}${meta.length ? `（${meta.join(" · ")}）` : ""}`);
		if (r.url) lines.push(`链接：${r.url}`);
		const body = r.summary || r.snippet || "";
		if (body) lines.push(String(body).trim());
		if (needContent && typeof r.content === "string" && r.content.trim()) {
			lines.push("", "正文摘录：", r.content.trim().slice(0, 3000));
		}
		lines.push("");
	});
	return lines.join("\n").trim();
}

export async function runSearch({
	query = "",
	provider = "auto",
	count = 5,
	depth = "basic",
	topic = "general",
	timeRange = "",
	startDate = "",
	endDate = "",
	includeDomains = [],
	excludeDomains = [],
	chunksPerSource = 0,
	minScore = 0,
	extractUrls = [],
	needContent = false,
	oriQuestion = "",
	env = process.env,
	fetchImpl = fetch,
}) {
	const tavilyKey = String(env.TAVILY_API_KEY || "").trim();
	const deepseekKey = String(env.DEEPSEEK_API_KEY || "").trim();

	if (Array.isArray(extractUrls) && extractUrls.length > 0) {
		if (!tavilyKey) return { ok: false, exitCode: 2, message: buildMissingKeyMessage("tavily") };
		try {
			const data = await extractTavily({ urls: extractUrls, query, chunksPerSource, depth, apiKey: tavilyKey, fetchImpl });
			return { ok: true, exitCode: 0, provider: "tavily-extract", data, formatted: formatTavilyExtractResults(data) };
		} catch (err) {
			return { ok: false, exitCode: 1, provider: "tavily-extract", message: err instanceof Error ? err.message : String(err) };
		}
	}

	const q = String(query || "").trim();
	if (!q) {
		return { ok: false, exitCode: 1, message: '缺少搜索关键词。用法：node search.mjs "关键词" [--provider auto|tavily|deepseek] [--count 5]' };
	}

	let chosen = "";
	if (provider === "tavily") {
		if (!tavilyKey) return { ok: false, exitCode: 2, message: buildMissingKeyMessage("tavily") };
		chosen = "tavily";
	} else if (provider === "deepseek") {
		if (!deepseekKey) return { ok: false, exitCode: 2, message: buildMissingKeyMessage("deepseek") };
		chosen = "deepseek";
	} else {
		if (tavilyKey) chosen = "tavily";
		else if (deepseekKey) chosen = "deepseek";
		else return { ok: false, exitCode: 2, message: buildMissingKeyMessage("auto") };
	}

	try {
		if (chosen === "tavily") {
			const data = await searchTavily({
				query: q, count, depth, topic, timeRange, startDate, endDate,
				includeDomains, excludeDomains, chunksPerSource, needContent, apiKey: tavilyKey, fetchImpl,
			});
			return { ok: true, exitCode: 0, provider: "tavily", data, formatted: formatTavilyResults(q, data, needContent, minScore) };
		}
		const data = await searchDeepSeek({ query: q, count, needContent, oriQuestion, apiKey: deepseekKey, fetchImpl });
		return { ok: true, exitCode: 0, provider: "deepseek", data, formatted: formatDeepSeekResults(q, data, needContent) };
	} catch (err) {
		return { ok: false, exitCode: 1, provider: chosen, message: err instanceof Error ? err.message : String(err) };
	}
}

const isDirectRun =
	Boolean(process.argv[1]) && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
	const opts = parseArgs(process.argv.slice(2));
	if (opts.help) {
		console.log(
			[
				'用法：node search.mjs "<查询词>" [选项]',
				"选项：",
				"  --provider auto|tavily|deepseek    搜索引擎（默认 auto：优先 Tavily，保底 DeepSeek）",
				"  --count, -n <1-50>                 返回条数（默认 5）",
				"  --depth basic|advanced             Tavily 搜索/提取深度（默认 basic）",
				"  --topic general|news|finance       Tavily 主题（默认 general）",
				"  --time-range day|week|month|year   Tavily 时间窗口",
				"  --from / --to YYYY-MM-DD           Tavily 精确起止日期",
				"  --include-domains a.com,b.com      Tavily 域名白名单",
				"  --exclude-domains c.com,d.com      Tavily 域名黑名单",
				"  --chunks-per-source <1-5>          Tavily 每源相关分段数（advanced/extract）",
				"  --min-score <0-1>                  Tavily 过滤低分噪声（推荐 0.5）",
				"  --extract url1,url2                Tavily Extract 两步法精读指定链接",
				"  --content                          在搜索结果中直接附带原文",
				"  --ori-question <文本>              DeepSeek 原始问题上下文",
				"  --json                             输出原始 JSON",
			].join("\n"),
		);
		process.exit(0);
	}
	const result = await runSearch(opts);
	if (!result.ok) {
		console.error(result.message);
		process.exit(result.exitCode ?? 1);
	}
	if (opts.json) {
		console.log(JSON.stringify({ provider: result.provider, ...(result.provider === "deepseek" ? { note: DEEPSEEK_QUALITY_NOTE } : {}), data: result.data }, null, 2));
	} else {
		console.log(result.formatted);
	}
}
