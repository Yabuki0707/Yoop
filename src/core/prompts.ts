import fs from "node:fs";
import path from "node:path";
import { getYoopPaths } from "./paths.js";
import { ensureDefaultPromptFiles } from "./prompt-seeding.js";
import { getLanguageMeta } from "./i18n.js";
import { formatSkillsPromptSection, listSkills } from "./skills.js";
import {
	BAN_WORD_TIER_LABELS,
	formatBanWordHitsText,
	formatBanWordsListText,
	getBanWordsConfigFromModules,
	resolveEffectiveBanWordsFromModules,
	scanTextForBanWordHitsFromModules,
} from "./ban-words.js";
import {
	asModuleType,
	asString,
	asStringArray,
	asTieredWords,
	clearJsonCache,
	clearTextCache,
	loadJsonDirHot,
	readIdentityJsonContent,
	readJsonHot,
	readTextHot,
	saveRawPromptJsonFile,
} from "./prompt-files.js";
import type {
	BanWordHit,
	BanWordsConfig,
	EffectiveBanWords,
	LanguageCode,
	MainPromptPreset,
	ModuleDetail,
	ModuleOptions,
	PromptModule,
	PromptState,
} from "./types.js";

export { DEFAULT_TASTE_TEMPLATE, ensureDefaultPromptFiles } from "./prompt-seeding.js";
export { collectConfigWarnings } from "./config-warnings.js";
export { getModelSizeHint } from "./model-hints.js";

let banPresetIdsCache: { home: string; dirMtimeMs: number; ids: Set<string> } | null = null;

function readDirMtime(dir: string): number {
	try {
		return fs.statSync(dir).mtimeMs;
	} catch {
		return -1;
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
	clearTextCache(filePath);
	banPresetIdsCache = null;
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

export function hasActiveBanWords(moduleIds: readonly string[]): boolean {
	if (moduleIds.length === 0) return false;
	if (moduleIds.includes("hard-ban-words")) return true;
	ensureDefaultPromptFiles();
	const paths = getYoopPaths();
	const dirMtimeMs = readDirMtime(paths.modulesDir);
	if (!banPresetIdsCache || banPresetIdsCache.home !== paths.home || banPresetIdsCache.dirMtimeMs !== dirMtimeMs) {
		const ids = new Set(
			listPromptModules()
				.filter((m) => m.type === "ban-words-preset")
				.map((m) => m.id),
		);
		banPresetIdsCache = { home: paths.home, dirMtimeMs, ids };
	}
	return moduleIds.some((id) => banPresetIdsCache!.ids.has(id));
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

	const raw = readTextHot(mod.filePath);
	return { ...mod, raw, resolvedContent };
}

export function readTastePrompt(): string {
	ensureDefaultPromptFiles();
	return readTextHot(getYoopPaths().tasteFile).trim();
}

export function saveTastePrompt(content: string): void {
	ensureDefaultPromptFiles();
	const filePath = getYoopPaths().tasteFile;
	fs.writeFileSync(filePath, content, "utf8");
	clearTextCache(filePath);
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

export interface ComposeSystemPromptStateOptions {
	mainPromptId?: string | undefined;
	projectRoot?: string | undefined;
	isSubagent?: boolean | undefined;
}

export function composeSystemPromptForState(
	state: PromptState,
	options: ComposeSystemPromptStateOptions = {},
): string {
	return composeSystemPrompt({
		mainPromptId: options.mainPromptId ?? state.mainPromptId,
		moduleIds: state.moduleIds,
		moduleOptions: state.moduleOptions,
		defaultCotLanguage: state.defaultCotLanguage,
		themeText: state.themeText,
		projectRoot: options.projectRoot ?? "",
		identityArmorBreak: state.identityArmorBreak ?? false,
		isSubagent: options.isSubagent ?? false,
		disabledSkills: state.disabledSkills ?? [],
	});
}
