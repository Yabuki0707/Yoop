import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ensureDir, getYoopPaths } from "./paths.js";
import { getLanguageMeta } from "./i18n.js";
import { formatSkillsPromptSection, listSkills } from "./skills.js";
import {
	BAN_WORD_TIER_LABELS,
	formatBanWordHitsText,
	formatBanWordsListText,
	getBanWordsConfigFromModules,
	resolveEffectiveBanWordsFromModules,
	scanTextForBanWordHitsFromModules,
	scanTextForBanWordsFromModules,
} from "./ban-words.js";
import {
	asModuleType,
	asString,
	asStringArray,
	asTieredWords,
	clearJsonCache,
	loadJsonDirHot,
	readIdentityJsonContent,
	readJsonHot,
	saveRawPromptJsonFile,
	seedJsonDir,
} from "./prompt-files.js";
import type {
	BanWordHit,
	BanWordsConfig,
	EffectiveBanWords,
	LanguageCode,
	MainPromptPreset,
	ModelRef,
	ModuleDetail,
	ModuleOptions,
	PromptModule,
} from "./types.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SEED_IDENTITY_FILE = path.resolve(__dirname, "..", "..", "data", "identity.json");
const SEED_SUBAGENT_IDENTITY_FILE = path.resolve(__dirname, "..", "..", "data", "subagent-identity.json");
const SEED_CRAFT_BASE_FILE = path.resolve(__dirname, "..", "..", "data", "craft-base.json");
const SEED_MAIN_DIR = path.resolve(__dirname, "..", "..", "data", "main");
const SEED_MODULES_DIR = path.resolve(__dirname, "..", "..", "data", "modules");

export const DEFAULT_TASTE_TEMPLATE = `# 个人喜好提示词（全局常驻，跨项目生效）

## 语言与节奏
- （写下你偏好的叙述语域、句长节奏、对白味道）

## 审美与留白
- （写下你喜欢的人物质感、情绪处理与留白程度）

## 个人雷点
- （写下你最讨厌的桥段或口癖）

## 参考样段（1～3 段，学节奏与口气，不抄内容）
- （可粘贴你最喜欢的文风样段）
`;

export function ensureDefaultPromptFiles(): void {
	const paths = getYoopPaths();
	ensureDir(paths.promptsDir);
	if (fs.existsSync(SEED_IDENTITY_FILE) && !fs.existsSync(paths.identityPromptFile)) {
		fs.copyFileSync(SEED_IDENTITY_FILE, paths.identityPromptFile);
	}
	if (fs.existsSync(SEED_SUBAGENT_IDENTITY_FILE) && !fs.existsSync(paths.subagentIdentityPromptFile)) {
		fs.copyFileSync(SEED_SUBAGENT_IDENTITY_FILE, paths.subagentIdentityPromptFile);
	}
	if (fs.existsSync(SEED_CRAFT_BASE_FILE) && !fs.existsSync(paths.craftBasePromptFile)) {
		fs.copyFileSync(SEED_CRAFT_BASE_FILE, paths.craftBasePromptFile);
	}
	seedJsonDir(SEED_MAIN_DIR, paths.mainPromptsDir);
	seedJsonDir(SEED_MODULES_DIR, paths.modulesDir);
	if (!fs.existsSync(paths.tasteFile)) {
		fs.writeFileSync(paths.tasteFile, DEFAULT_TASTE_TEMPLATE, "utf8");
	}
}

export function readIdentityPrompt(armorBreak = false): string {
	ensureDefaultPromptFiles();
	return readIdentityJsonContent(getYoopPaths().identityPromptFile, armorBreak);
}

export function saveRawIdentityPrompt(rawJsonText: string): void {
	ensureDefaultPromptFiles();
	saveRawPromptJsonFile(getYoopPaths().identityPromptFile, "identity", rawJsonText);
}

export function readSubagentIdentityPrompt(armorBreak = false): string {
	ensureDefaultPromptFiles();
	return readIdentityJsonContent(getYoopPaths().subagentIdentityPromptFile, armorBreak);
}

export function saveRawSubagentIdentityPrompt(rawJsonText: string): void {
	ensureDefaultPromptFiles();
	saveRawPromptJsonFile(getYoopPaths().subagentIdentityPromptFile, "subagent-identity", rawJsonText);
}

export function readCraftBasePrompt(): string {
	ensureDefaultPromptFiles();
	const data = readJsonHot(getYoopPaths().craftBasePromptFile);
	return data ? asString(data.content).trim() : "";
}

export function saveRawCraftBasePrompt(rawJsonText: string): void {
	ensureDefaultPromptFiles();
	saveRawPromptJsonFile(getYoopPaths().craftBasePromptFile, "craft-base", rawJsonText);
}

export function listMainPrompts(): MainPromptPreset[] {
	ensureDefaultPromptFiles();
	return loadJsonDirHot(getYoopPaths().mainPromptsDir).map(({ id, filePath, data }) => ({
		id,
		label: asString(data.label, id),
		description: asString(data.description),
		content: asString(data.content),
		useBase: data.useBase === true,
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
		const tieredWords = asTieredWords(data.tieredWords);
		const rawWords = asStringArray(data.words);
		const words =
			rawWords.length > 0
				? rawWords
				: [...new Set([...tieredWords.strict, ...tieredWords.repeat, ...tieredWords.frequent])];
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
			words,
			tieredWords,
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
	clearJsonCache(filePath);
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

export function scanTextForBanWordHits(
	text: string | null | undefined,
	moduleIds: readonly string[] = [],
	moduleOptions: ModuleOptions = {},
): BanWordHit[] {
	return scanTextForBanWordHitsFromModules(text, listPromptModules(), moduleIds, moduleOptions);
}

export function scanTextForBanWords(
	text: string | null | undefined,
	moduleIds: readonly string[] = [],
	moduleOptions: ModuleOptions = {},
): string[] {
	return scanTextForBanWordsFromModules(text, listPromptModules(), moduleIds, moduleOptions);
}

export { BAN_WORD_TIER_LABELS, formatBanWordHitsText, formatBanWordsListText };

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
		const tw = mod.tieredWords;
		const hasTiered = tw.strict.length > 0 || tw.repeat.length > 0 || tw.frequent.length > 0;
		if (hasTiered) {
			if (tw.strict.length > 0) lines.push(`严格禁止（${tw.strict.length}）：${tw.strict.join("、")}`);
			if (tw.repeat.length > 0) lines.push(`2次以上禁止（${tw.repeat.length}）：${tw.repeat.join("、")}`);
			if (tw.frequent.length > 0) lines.push(`多处使用禁止（${tw.frequent.length}）：${tw.frequent.join("、")}`);
		} else if (mod.words.length > 0) {
			lines.push(`禁用词（${mod.words.length}）：${mod.words.join("、")}`);
		}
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
	identityArmorBreak?: boolean | undefined;
	isSubagent?: boolean | undefined;
	disabledSkills?: readonly string[] | undefined;
}

export function composeSystemPrompt({
	mainPromptId,
	moduleIds = [],
	moduleOptions = {},
	defaultCotLanguage = "zh-CN",
	themeText = "",
	projectRoot = "",
	identityArmorBreak = false,
	isSubagent = false,
	disabledSkills = [],
}: ComposeSystemPromptParams): string {
	ensureDefaultPromptFiles();
	const parts: string[] = [];

	const identityText = isSubagent
		? readSubagentIdentityPrompt(identityArmorBreak)
		: readIdentityPrompt(identityArmorBreak);
	if (identityText) parts.push(identityText);

	const main = listMainPrompts().find((p) => p.id === mainPromptId);
	if (main?.useBase) {
		const baseText = readCraftBasePrompt();
		if (baseText) parts.push(baseText);
	}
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
