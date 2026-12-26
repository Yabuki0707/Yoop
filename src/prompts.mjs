import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ensureDir, getYoopPaths } from "./paths.mjs";
import { getLanguageMeta } from "./i18n.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SEED_MAIN_DIR = path.resolve(__dirname, "..", "data", "main");
const SEED_MODULES_DIR = path.resolve(__dirname, "..", "data", "modules");

export const DEFAULT_TASTE_TEMPLATE = `# 个人喜好提示词（全局常驻，跨项目生效）

## 语言与节奏
- （写下你偏好的叙述语域、句长节奏、对白味道）

## 审美与留白
- （写下你喜欢的人物质感、情绪处理与留白程度）

## 个人雷点
- （写下你最讨厌的桥段或口癖）
`;

// Hot-reload file cache keyed by full path -> { mtimeMs, size, data }
const jsonFileCache = new Map();

function readJsonHot(filePath) {
	try {
		const stat = fs.statSync(filePath);
		const cached = jsonFileCache.get(filePath);
		if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
			return cached.data;
		}
		const data = JSON.parse(fs.readFileSync(filePath, "utf8"));
		jsonFileCache.set(filePath, { mtimeMs: stat.mtimeMs, size: stat.size, data });
		return data;
	} catch {
		jsonFileCache.delete(filePath);
		return null;
	}
}

function loadJsonDirHot(dir) {
	if (!fs.existsSync(dir)) return [];
	const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
	const activeSet = new Set();
	const results = [];
	for (const f of files) {
		const filePath = path.join(dir, f);
		activeSet.add(filePath);
		const data = readJsonHot(filePath);
		if (!data || typeof data !== "object") continue;
		const id = typeof data.id === "string" && data.id.trim() ? data.id.trim() : f.slice(0, -5);
		results.push({ ...data, id, filePath });
	}
	// Prune deleted files from cache
	for (const key of jsonFileCache.keys()) {
		if (path.dirname(key) === path.resolve(dir) && !activeSet.has(key)) {
			jsonFileCache.delete(key);
		}
	}
	results.sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || a.id.localeCompare(b.id));
	return results;
}

function seedJsonDir(srcDir, dstDir) {
	ensureDir(dstDir);
	if (!fs.existsSync(srcDir)) return;
	for (const f of fs.readdirSync(srcDir)) {
		if (!f.endsWith(".json")) continue;
		const dst = path.join(dstDir, f);
		if (!fs.existsSync(dst)) {
			fs.copyFileSync(path.join(srcDir, f), dst);
		}
	}
}

export function ensureDefaultPromptFiles() {
	const paths = getYoopPaths();
	seedJsonDir(SEED_MAIN_DIR, paths.mainPromptsDir);
	seedJsonDir(SEED_MODULES_DIR, paths.modulesDir);
	if (!fs.existsSync(paths.tasteFile)) {
		fs.writeFileSync(paths.tasteFile, DEFAULT_TASTE_TEMPLATE, "utf8");
	}
}

export function listMainPrompts() {
	ensureDefaultPromptFiles();
	const paths = getYoopPaths();
	return loadJsonDirHot(paths.mainPromptsDir).map((p) => ({
		id: p.id,
		label: p.label || p.id,
		description: p.description || "",
		content: typeof p.content === "string" ? p.content : "",
		order: p.order ?? 999,
		filePath: p.filePath,
	}));
}

export function listPromptModules() {
	ensureDefaultPromptFiles();
	const paths = getYoopPaths();
	return loadJsonDirHot(paths.modulesDir).map((m) => ({
		id: m.id,
		label: m.label || m.id,
		summary: m.summary || m.description || "",
		description: m.summary || m.description || "",
		order: m.order ?? 999,
		editable: m.editable !== false,
		type: m.type || "prompt",
		target: m.target || null,
		content: typeof m.content === "string" ? m.content : "",
		words: Array.isArray(m.words) ? m.words.map((w) => String(w).trim()).filter(Boolean) : [],
		patterns: Array.isArray(m.patterns) ? m.patterns.map((p) => String(p).trim()).filter(Boolean) : [],
		defaultOptions: m.defaultOptions && typeof m.defaultOptions === "object" ? m.defaultOptions : {},
		filePath: m.filePath,
	}));
}

export function saveModuleJson(id, nextObj) {
	ensureDefaultPromptFiles();
	const paths = getYoopPaths();
	const existing = listPromptModules().find((m) => m.id === id);
	const filePath = existing?.filePath || path.join(paths.modulesDir, `${id}.json`);
	const clean = { ...nextObj };
	delete clean.filePath;
	delete clean.description;
	const tmp = `${filePath}.${process.pid}.tmp`;
	fs.writeFileSync(tmp, `${JSON.stringify(clean, null, 2)}\n`, "utf8");
	fs.renameSync(tmp, filePath);
	jsonFileCache.delete(filePath);
}

export function saveRawModuleJson(id, rawJsonText) {
	const parsed = JSON.parse(rawJsonText);
	if (!parsed || typeof parsed !== "object") throw new Error("模块 JSON 必须是对象");
	saveModuleJson(id, { ...parsed, id: parsed.id || id });
}

export function getBanWordsConfig(moduleOptions = {}) {
	const hub = listPromptModules().find((m) => m.id === "hard-ban-words");
	const defs = hub?.defaultOptions || {};
	const opt = moduleOptions?.["hard-ban-words"] || {};
	const injectInPrompt = typeof opt.injectInPrompt === "boolean" ? opt.injectInPrompt : defs.injectInPrompt !== false;
	const rawAction = opt.onWriteAction || defs.onWriteAction || "warn";
	const onWriteAction = rawAction === "none" || rawAction === "warn" || rawAction === "reject" ? rawAction : "warn";
	const customWords = Array.isArray(opt.customWords)
		? opt.customWords.map((w) => String(w).trim()).filter(Boolean)
		: Array.isArray(defs.customWords)
			? defs.customWords.map((w) => String(w).trim()).filter(Boolean)
			: [];
	return { injectInPrompt, onWriteAction, customWords };
}

export function resolveEffectiveBanWords(moduleIds = [], moduleOptions = {}) {
	const mods = listPromptModules();
	const activeSet = new Set(moduleIds);
	const config = getBanWordsConfig(moduleOptions);

	const activePresets = mods.filter(
		(m) => m.type === "ban-words-preset" && m.target === "hard-ban-words" && activeSet.has(m.id),
	);

	const wordMap = new Map(); // word -> Set(sources)
	const patternMap = new Map(); // pattern -> Set(sources)

	const addWord = (w, src) => {
		const trimmed = String(w || "").trim();
		if (!trimmed) return;
		if (!wordMap.has(trimmed)) wordMap.set(trimmed, new Set());
		wordMap.get(trimmed).add(src);
	};
	const addPattern = (p, src) => {
		const trimmed = String(p || "").trim();
		if (!trimmed) return;
		if (!patternMap.has(trimmed)) patternMap.set(trimmed, new Set());
		patternMap.get(trimmed).add(src);
	};

	for (const preset of activePresets) {
		for (const w of preset.words) addWord(w, preset.label);
		for (const p of preset.patterns) addPattern(p, preset.label);
	}
	for (const w of config.customWords) {
		addWord(w, "自定义");
	}

	const isEnabled = activeSet.has("hard-ban-words") || activePresets.length > 0;
	return {
		isEnabled,
		injectInPrompt: config.injectInPrompt,
		onWriteAction: config.onWriteAction,
		customWords: config.customWords,
		activePresets: activePresets.map((p) => ({ id: p.id, label: p.label, count: p.words.length })),
		words: [...wordMap.keys()],
		patterns: [...patternMap.keys()],
		wordSources: wordMap,
		patternSources: patternMap,
	};
}

export function scanTextForBanWords(text, moduleIds = [], moduleOptions = {}) {
	const body = String(text || "");
	if (!body) return [];
	const eff = resolveEffectiveBanWords(moduleIds, moduleOptions);
	if (!eff.isEnabled || eff.words.length === 0) return [];
	const hits = [];
	for (const w of eff.words) {
		if (body.includes(w)) hits.push(w);
	}
	return hits;
}

export function formatBanWordsListText(eff) {
	const lines = [];
	if (eff.words.length > 0) {
		lines.push(`- 禁用词：${eff.words.join("、")}`);
	}
	if (eff.patterns.length > 0) {
		lines.push(`- 禁用句式：${eff.patterns.map((p) => `「${p}」`).join("、")}`);
	}
	return lines.join("\n");
}

export function readModuleDetail(id, { moduleIds = [], moduleOptions = {}, defaultCotLanguage = "zh-CN" } = {}) {
	const mod = listPromptModules().find((m) => m.id === id);
	if (!mod) return null;
	let resolvedContent = mod.content;

	if (mod.id === "cot-language") {
		const langCode = moduleOptions?.["cot-language"]?.language || defaultCotLanguage || "zh-CN";
		resolvedContent = resolvedContent.replace(/\{\{cotLanguage\}\}/g, getLanguageMeta(langCode).promptName);
	} else if (mod.type === "ban-words") {
		const eff = resolveEffectiveBanWords(moduleIds, moduleOptions);
		const listText = formatBanWordsListText(eff) || "（当前禁词表为空）";
		resolvedContent = resolvedContent.replace(/\{\{banWordsList\}\}/g, listText);
	} else if (mod.type === "ban-words-preset") {
		const lines = [];
		if (mod.words.length > 0) lines.push(`禁用词（${mod.words.length}）：${mod.words.join("、")}`);
		if (mod.patterns.length > 0) lines.push(`禁用句式（${mod.patterns.length}）：${mod.patterns.map((p) => `「${p}」`).join("、")}`);
		resolvedContent = lines.join("\n\n");
	}

	const raw = fs.existsSync(mod.filePath) ? fs.readFileSync(mod.filePath, "utf8") : "";
	return {
		...mod,
		raw,
		resolvedContent,
	};
}

export function readTastePrompt() {
	ensureDefaultPromptFiles();
	const filePath = getYoopPaths().tasteFile;
	if (!fs.existsSync(filePath)) return "";
	return fs.readFileSync(filePath, "utf8").trim();
}

export function saveTastePrompt(content) {
	ensureDefaultPromptFiles();
	fs.writeFileSync(getYoopPaths().tasteFile, content, "utf8");
}

export function isSubstantiveTemplateText(text) {
	const cleaned = (text || "").trim();
	if (!cleaned) return false;
	const lines = cleaned
		.split(/\r?\n/)
		.map((l) => l.trim())
		.filter((l) => l && !l.startsWith("#") && !l.startsWith("- （") && !l.endsWith("："));
	return lines.length > 0;
}

export function composeSystemPrompt({
	mainPromptId,
	moduleIds = [],
	moduleOptions = {},
	defaultCotLanguage = "zh-CN",
	themeText = "",
	projectRoot = "",
}) {
	ensureDefaultPromptFiles();
	const parts = [];

	const main = listMainPrompts().find((p) => p.id === mainPromptId);
	if (main?.content) parts.push(main.content.trim());

	const mods = listPromptModules();
	const activeSet = new Set(moduleIds);

	for (const mod of mods) {
		if (!activeSet.has(mod.id)) continue;
		// Shortcut presets feed into hard-ban-words; never inject separately (zero duplication!)
		if (mod.type === "ban-words-preset") continue;
		if (mod.type === "ban-words") continue;

		let text = (mod.content || "").trim();
		if (mod.id === "cot-language") {
			const langCode = moduleOptions?.["cot-language"]?.language || defaultCotLanguage || "zh-CN";
			text = text.replace(/\{\{cotLanguage\}\}/g, getLanguageMeta(langCode).promptName);
		}
		if (text) parts.push(text);
	}

	// Unified ban-words module injection (only once, deduplicated, respects injectInPrompt toggle)
	const banHub = mods.find((m) => m.id === "hard-ban-words");
	const banEff = resolveEffectiveBanWords(moduleIds, moduleOptions);
	if (banHub && banEff.isEnabled && banEff.injectInPrompt) {
		const listText = formatBanWordsListText(banEff);
		if (listText) {
			const template = (banHub.content || "{{banWordsList}}").trim();
			parts.push(template.replace(/\{\{banWordsList\}\}/g, listText));
		}
	}

	const taste = readTastePrompt();
	if (isSubstantiveTemplateText(taste)) {
		parts.push(`## 个人喜好\n${taste}`);
	}

	if (isSubstantiveTemplateText(themeText)) {
		parts.push(`## 本项目主题\n${themeText.trim()}`);
	}

	if (projectRoot) {
		parts.push(`当前写作项目目录：${path.resolve(projectRoot)}\n你仅可在当前项目目录内按权限进行文件操作。`);
	}

	return parts.join("\n\n---\n\n");
}

export function getModelSizeHint(model) {
	if (!model) return null;
	const id = `${model.provider || ""}/${model.id || ""}`.toLowerCase();
	if (/flash|mini|nano|haiku|small|tiny|\b([1-9]|1[0-4]|27|32|35)b\b|iq[23]|xxs/.test(id)) {
		return "Flash / 小参数档，建议用「短小喂饭」并显式喂入设定";
	}
	return null;
}
