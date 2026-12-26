import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ensureDir, getYoopPaths } from "./paths.js";
import { getLanguageMeta } from "./i18n.js";
import { formatSkillsPromptSection, listSkills } from "./skills.js";
import {
	formatBanWordsListText,
	getBanWordsConfigFromModules,
	resolveEffectiveBanWordsFromModules,
	scanTextForBanWordsFromModules,
} from "./ban-words.js";
import type {
	BanWordsConfig,
	EffectiveBanWords,
	LanguageCode,
	MainPromptPreset,
	ModelRef,
	ModuleDetail,
	ModuleOptions,
	PromptModule,
	PromptModuleType,
} from "./types.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SEED_MAIN_DIR = path.resolve(__dirname, "..", "..", "data", "main");
const SEED_MODULES_DIR = path.resolve(__dirname, "..", "..", "data", "modules");

export const DEFAULT_TASTE_TEMPLATE = `# 个人喜好提示词（全局常驻，跨项目生效）

## 语言与节奏
- （写下你偏好的叙述语域、句长节奏、对白味道）

## 审美与留白
- （写下你喜欢的人物质感、情绪处理与留白程度）

## 个人雷点
- （写下你最讨厌的桥段或口癖）
`;

interface CacheEntry {
	mtimeMs: number;
	size: number;
	data: Record<string, unknown>;
}

const jsonFileCache = new Map<string, CacheEntry>();

function readJsonHot(filePath: string): Record<string, unknown> | null {
	try {
		const stat = fs.statSync(filePath);
		const cached = jsonFileCache.get(filePath);
		if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
			return cached.data;
		}
		const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as unknown;
		if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
			jsonFileCache.delete(filePath);
			return null;
		}
		const data = parsed as Record<string, unknown>;
		jsonFileCache.set(filePath, { mtimeMs: stat.mtimeMs, size: stat.size, data });
		return data;
	} catch {
		jsonFileCache.delete(filePath);
		return null;
	}
}

interface RawJsonRecord {
	id: string;
	filePath: string;
	data: Record<string, unknown>;
}

function loadJsonDirHot(dir: string): RawJsonRecord[] {
	if (!fs.existsSync(dir)) return [];
	const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
	const activeSet = new Set<string>();
	const results: RawJsonRecord[] = [];
	for (const f of files) {
		const filePath = path.join(dir, f);
		activeSet.add(filePath);
		const data = readJsonHot(filePath);
		if (!data) continue;
		const rawId = data.id;
		const id = typeof rawId === "string" && rawId.trim() ? rawId.trim() : f.slice(0, -5);
		results.push({ id, filePath, data });
	}
	const resolvedDir = path.resolve(dir);
	for (const key of jsonFileCache.keys()) {
		if (path.dirname(key) === resolvedDir && !activeSet.has(key)) {
			jsonFileCache.delete(key);
		}
	}
	results.sort((a, b) => {
		const oa = typeof a.data.order === "number" ? a.data.order : 999;
		const ob = typeof b.data.order === "number" ? b.data.order : 999;
		return oa - ob || a.id.localeCompare(b.id);
	});
	return results;
}

function seedJsonDir(srcDir: string, dstDir: string): void {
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

function asString(v: unknown, fallback = ""): string {
	return typeof v === "string" ? v : fallback;
}

function asStringArray(v: unknown): string[] {
	if (!Array.isArray(v)) return [];
	return v.map((item) => String(item).trim()).filter(Boolean);
}

function asModuleType(v: unknown): PromptModuleType {
	if (v === "ban-words" || v === "ban-words-preset") return v;
	return "prompt";
}

export function ensureDefaultPromptFiles(): void {
	const paths = getYoopPaths();
	seedJsonDir(SEED_MAIN_DIR, paths.mainPromptsDir);
	seedJsonDir(SEED_MODULES_DIR, paths.modulesDir);
	if (!fs.existsSync(paths.tasteFile)) {
		fs.writeFileSync(paths.tasteFile, DEFAULT_TASTE_TEMPLATE, "utf8");
	}
}

export function listMainPrompts(): MainPromptPreset[] {
	ensureDefaultPromptFiles();
	return loadJsonDirHot(getYoopPaths().mainPromptsDir).map(({ id, filePath, data }) => ({
		id,
		label: asString(data.label, id),
		description: asString(data.description),
		content: asString(data.content),
		order: typeof data.order === "number" ? data.order : 999,
		filePath,
	}));
}

export function listPromptModules(): PromptModule[] {
	ensureDefaultPromptFiles();
	return loadJsonDirHot(getYoopPaths().modulesDir).map(({ id, filePath, data }) => {
		const summary = asString(data.summary) || asString(data.description);
		const defaultOptions =
			data.defaultOptions && typeof data.defaultOptions === "object" && !Array.isArray(data.defaultOptions)
				? (data.defaultOptions as Record<string, unknown>)
				: {};
		return {
			id,
			label: asString(data.label, id),
			summary,
			description: summary,
			order: typeof data.order === "number" ? data.order : 999,
			editable: data.editable !== false,
			type: asModuleType(data.type),
			target: typeof data.target === "string" ? data.target : null,
			content: asString(data.content),
			words: asStringArray(data.words),
			patterns: asStringArray(data.patterns),
			defaultOptions,
			filePath,
		};
	});
}

export function saveModuleJson(id: string, nextObj: Record<string, unknown>): void {
	ensureDefaultPromptFiles();
	const paths = getYoopPaths();
	const existing = listPromptModules().find((m) => m.id === id);
	const filePath = existing?.filePath ?? path.join(paths.modulesDir, `${id}.json`);
	const clean: Record<string, unknown> = { ...nextObj };
	delete clean.filePath;
	delete clean.description;
	const tmp = `${filePath}.${process.pid}.tmp`;
	fs.writeFileSync(tmp, `${JSON.stringify(clean, null, 2)}\n`, "utf8");
	fs.renameSync(tmp, filePath);
	jsonFileCache.delete(filePath);
}

export function saveRawModuleJson(id: string, rawJsonText: string): void {
	const parsed = JSON.parse(rawJsonText) as unknown;
	if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
		throw new Error("模块 JSON 必须是对象");
	}
	const obj = parsed as Record<string, unknown>;
	saveModuleJson(id, { ...obj, id: typeof obj.id === "string" && obj.id ? obj.id : id });
}

export function getBanWordsConfig(moduleOptions: ModuleOptions = {}): BanWordsConfig {
	return getBanWordsConfigFromModules(listPromptModules(), moduleOptions);
}

export function resolveEffectiveBanWords(
	moduleIds: readonly string[] = [],
	moduleOptions: ModuleOptions = {},
): EffectiveBanWords {
	return resolveEffectiveBanWordsFromModules(listPromptModules(), moduleIds, moduleOptions);
}

export function scanTextForBanWords(
	text: string | null | undefined,
	moduleIds: readonly string[] = [],
	moduleOptions: ModuleOptions = {},
): string[] {
	return scanTextForBanWordsFromModules(text, listPromptModules(), moduleIds, moduleOptions);
}

export { formatBanWordsListText };

export interface ReadModuleDetailOptions {
	moduleIds?: readonly string[] | undefined;
	moduleOptions?: ModuleOptions | undefined;
	defaultCotLanguage?: LanguageCode | undefined;
}

export function readModuleDetail(id: string, opts: ReadModuleDetailOptions = {}): ModuleDetail | null {
	const mods = listPromptModules();
	const mod = mods.find((m) => m.id === id);
	if (!mod) return null;
	const moduleIds = opts.moduleIds ?? [];
	const moduleOptions = opts.moduleOptions ?? {};
	const defaultCotLanguage = opts.defaultCotLanguage ?? "zh-CN";
	let resolvedContent = mod.content;

	if (mod.id === "cot-language") {
		const langCode = moduleOptions["cot-language"]?.language ?? defaultCotLanguage;
		resolvedContent = resolvedContent.replace(/\{\{cotLanguage\}\}/g, getLanguageMeta(langCode).promptName);
	} else if (mod.type === "ban-words") {
		const eff = resolveEffectiveBanWordsFromModules(mods, moduleIds, moduleOptions);
		const listText = formatBanWordsListText(eff) || "（当前禁词表为空）";
		resolvedContent = resolvedContent.replace(/\{\{banWordsList\}\}/g, listText);
	} else if (mod.type === "ban-words-preset") {
		const lines: string[] = [];
		if (mod.words.length > 0) lines.push(`禁用词（${mod.words.length}）：${mod.words.join("、")}`);
		if (mod.patterns.length > 0) {
			lines.push(`禁用句式（${mod.patterns.length}）：${mod.patterns.map((p) => `「${p}」`).join("、")}`);
		}
		resolvedContent = lines.join("\n\n");
	}

	const raw = fs.existsSync(mod.filePath) ? fs.readFileSync(mod.filePath, "utf8") : "";
	return { ...mod, raw, resolvedContent };
}

export function readTastePrompt(): string {
	ensureDefaultPromptFiles();
	const filePath = getYoopPaths().tasteFile;
	if (!fs.existsSync(filePath)) return "";
	return fs.readFileSync(filePath, "utf8").trim();
}

export function saveTastePrompt(content: string): void {
	ensureDefaultPromptFiles();
	fs.writeFileSync(getYoopPaths().tasteFile, content, "utf8");
}

export function isSubstantiveTemplateText(text: string | null | undefined): boolean {
	const cleaned = (text ?? "").trim();
	if (!cleaned) return false;
	const lines = cleaned
		.split(/\r?\n/)
		.map((l) => l.trim())
		.filter((l) => l && !l.startsWith("#") && !l.startsWith("- （") && !l.endsWith("："));
	return lines.length > 0;
}

export interface ComposeSystemPromptParams {
	mainPromptId: string;
	moduleIds?: readonly string[] | undefined;
	moduleOptions?: ModuleOptions | undefined;
	defaultCotLanguage?: LanguageCode | undefined;
	themeText?: string | undefined;
	projectRoot?: string | undefined;
	disabledSkills?: readonly string[] | undefined;
}

export function composeSystemPrompt({
	mainPromptId,
	moduleIds = [],
	moduleOptions = {},
	defaultCotLanguage = "zh-CN",
	themeText = "",
	projectRoot = "",
	disabledSkills = [],
}: ComposeSystemPromptParams): string {
	ensureDefaultPromptFiles();
	const parts: string[] = [];

	const main = listMainPrompts().find((p) => p.id === mainPromptId);
	if (main?.content) parts.push(main.content.trim());

	const mods = listPromptModules();
	const activeSet = new Set(moduleIds);

	for (const mod of mods) {
		if (!activeSet.has(mod.id)) continue;
		if (mod.type === "ban-words-preset" || mod.type === "ban-words") continue;

		let text = mod.content.trim();
		if (mod.id === "cot-language") {
			const langCode = moduleOptions["cot-language"]?.language ?? defaultCotLanguage;
			text = text.replace(/\{\{cotLanguage\}\}/g, getLanguageMeta(langCode).promptName);
		}
		if (text) parts.push(text);
	}

	const banHub = mods.find((m) => m.id === "hard-ban-words");
	const banEff = resolveEffectiveBanWordsFromModules(mods, moduleIds, moduleOptions);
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

	const skillsSection = formatSkillsPromptSection(listSkills(projectRoot || undefined), disabledSkills);
	if (skillsSection) {
		parts.push(skillsSection);
	}

	return parts.join("\n\n---\n\n");
}

export function getModelSizeHint(model: ModelRef | null | undefined): string | null {
	if (!model) return null;
	const id = `${model.provider || ""}/${model.id || ""}`.toLowerCase();
	if (/flash|mini|nano|haiku|small|tiny|\b([1-9]|1[0-4]|27|32|35)b\b|iq[23]|xxs/.test(id)) {
		return "Flash / 小参数档，建议用「短小喂饭」并显式喂入设定";
	}
	return null;
}
