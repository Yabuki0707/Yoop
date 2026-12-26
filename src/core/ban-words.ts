import type { BanWordsAction, BanWordsConfig, EffectiveBanWords, ModuleOptions, PromptModule } from "./types.js";

function normalizeWordList(raw: unknown): string[] {
	if (!Array.isArray(raw)) return [];
	return raw.map((w) => String(w).trim()).filter(Boolean);
}

export function getBanWordsConfigFromModules(
	modules: readonly PromptModule[],
	moduleOptions: ModuleOptions = {},
): BanWordsConfig {
	const hub = modules.find((m) => m.id === "hard-ban-words");
	const defs = hub?.defaultOptions ?? {};
	const opt = moduleOptions["hard-ban-words"] ?? {};
	const injectInPrompt =
		typeof opt.injectInPrompt === "boolean" ? opt.injectInPrompt : defs.injectInPrompt !== false;
	const rawAction = opt.onWriteAction ?? defs.onWriteAction ?? "warn";
	const onWriteAction: BanWordsAction =
		rawAction === "none" || rawAction === "warn" || rawAction === "reject" ? rawAction : "warn";
	const customWords = Array.isArray(opt.customWords)
		? normalizeWordList(opt.customWords)
		: normalizeWordList(defs.customWords);
	return { injectInPrompt, onWriteAction, customWords };
}

export function resolveEffectiveBanWordsFromModules(
	modules: readonly PromptModule[],
	moduleIds: readonly string[] = [],
	moduleOptions: ModuleOptions = {},
): EffectiveBanWords {
	const activeSet = new Set(moduleIds);
	const config = getBanWordsConfigFromModules(modules, moduleOptions);
	const activePresets = modules.filter(
		(m) => m.type === "ban-words-preset" && m.target === "hard-ban-words" && activeSet.has(m.id),
	);

	const wordMap = new Map<string, Set<string>>();
	const patternMap = new Map<string, Set<string>>();

	const addTo = (map: Map<string, Set<string>>, value: string, src: string): void => {
		const trimmed = value.trim();
		if (!trimmed) return;
		let set = map.get(trimmed);
		if (!set) {
			set = new Set<string>();
			map.set(trimmed, set);
		}
		set.add(src);
	};

	for (const preset of activePresets) {
		for (const w of preset.words) addTo(wordMap, w, preset.label);
		for (const p of preset.patterns) addTo(patternMap, p, preset.label);
	}
	for (const w of config.customWords) {
		addTo(wordMap, w, "自定义");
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

export function scanTextForBanWordsFromModules(
	text: string | null | undefined,
	modules: readonly PromptModule[],
	moduleIds: readonly string[] = [],
	moduleOptions: ModuleOptions = {},
): string[] {
	const body = String(text ?? "");
	if (!body) return [];
	const eff = resolveEffectiveBanWordsFromModules(modules, moduleIds, moduleOptions);
	if (!eff.isEnabled || eff.words.length === 0) return [];
	return eff.words.filter((w) => body.includes(w));
}

export function formatBanWordsListText(eff: EffectiveBanWords): string {
	const lines: string[] = [];
	if (eff.words.length > 0) {
		lines.push(`- 禁用词：${eff.words.join("、")}`);
	}
	if (eff.patterns.length > 0) {
		lines.push(`- 禁用句式：${eff.patterns.map((p) => `「${p}」`).join("、")}`);
	}
	return lines.join("\n");
}
