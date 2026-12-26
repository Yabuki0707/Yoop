#!/usr/bin/env node
import path from "node:path";
import { fileURLToPath } from "node:url";

const TAVILY_ENDPOINT = "https://api.tavily.com/search";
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

export function parseArgs(argv) {
	const opts = {
		query: "",
		provider: "auto",
		count: 5,
		depth: "basic",
		topic: "general",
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
		} else if (arg === "--ori-question" && argv[i + 1]) {
			opts.oriQuestion = String(argv[++i]);
		} else if (!arg.startsWith("-")) {
			positional.push(arg);
		}
	}
	opts.query = positional.join(" ").trim();
	return opts;
}

export async function searchTavily({ query, count, depth, topic, needContent, apiKey, fetchImpl = fetch }) {
	const res = await fetchImpl(TAVILY_ENDPOINT, {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			Authorization: `Bearer ${apiKey}`,
		},
		body: JSON.stringify({
			api_key: apiKey,
			query,
			max_results: Math.min(20, Math.max(1, count)),
			search_depth: depth === "advanced" ? "advanced" : "basic",
			topic: topic === "news" ? "news" : "general",
			include_answer: true,
			include_raw_content: Boolean(needContent),
		}),
	});
	const data = await res.json().catch(() => ({}));
	if (!res.ok) {
		const msg = data?.detail?.error || data?.error || data?.message || `HTTP ${res.status}`;
		throw new Error(`Tavily 搜索失败（HTTP ${res.status}）：${msg}`);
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

export function formatTavilyResults(query, data, needContent) {
	const lines = [`# 搜索结果（Tavily）`, `查询：${query}`, ""];
	if (data?.answer) {
		lines.push(`## 概要`, String(data.answer).trim(), "");
	}
	const results = Array.isArray(data?.results) ? data.results : [];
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
	query,
	provider = "auto",
	count = 5,
	depth = "basic",
	topic = "general",
	needContent = false,
	oriQuestion = "",
	env = process.env,
	fetchImpl = fetch,
}) {
	const q = String(query || "").trim();
	if (!q) {
		return { ok: false, exitCode: 1, message: "缺少搜索关键词。用法：node search.mjs \"关键词\" [--provider auto|tavily|deepseek] [--count 5] [--content]" };
	}

	const tavilyKey = String(env.TAVILY_API_KEY || "").trim();
	const deepseekKey = String(env.DEEPSEEK_API_KEY || "").trim();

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
			const data = await searchTavily({ query: q, count, depth, topic, needContent, apiKey: tavilyKey, fetchImpl });
			return { ok: true, exitCode: 0, provider: "tavily", data, formatted: formatTavilyResults(q, data, needContent) };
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
				"  --provider auto|tavily|deepseek  搜索引擎（默认 auto：优先 Tavily，保底 DeepSeek）",
				"  --count, -n <1-50>               返回条数（默认 5）",
				"  --content                        附带网页正文",
				"  --depth basic|advanced           Tavily 搜索深度（默认 basic）",
				"  --topic general|news             Tavily 主题（默认 general）",
				"  --ori-question <文本>            DeepSeek 原始问题上下文",
				"  --json                           输出原始 JSON",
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
