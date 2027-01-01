import type {
	BanWordHit,
	BanWordsAction,
	BanWordsConfig,
	BanWordTier,
	BanWordTierMode,
	EffectiveBanWords,
	ModuleOptions,
	PromptModule,
} from "./types.js";

export const BAN_WORD_TIER_THRESHOLDS: Record<BanWordTier, number> = {
	strict: 1,
	repeat: 2,
	frequent: 3,
};

export const BAN_WORD_TIER_LABELS: Record<BanWordTier, string> = {
	strict: "严格禁止",
	repeat: "2次以上禁止",
	frequent: "多处使用禁止",
};

const TIER_RANK: Record<BanWordTier, number> = {
	strict: 1,
	repeat: 2,
	frequent: 3,
};

function normalizeWordList(raw: unknown): string[] {
	if (!Array.isArray(raw)) return [];
	return raw.map((w) => String(w).trim()).filter(Boolean);
}

function asTierMode(raw: unknown, fallback: BanWordTierMode = "auto"): BanWordTierMode {
	if (raw === "auto" || raw === "strict" || raw === "repeat" || raw === "frequent") {
		return raw;
	}
	return fallback;
}

function countOccurrences(haystack: string, needle: string): number {
	if (!needle) return 0;
	let count = 0;
	let pos = 0;
	while (true) {
		const idx = haystack.indexOf(needle, pos);
		if (idx < 0) break;
		count += 1;
		pos = idx + needle.length;
	}
	return count;
}

export function getBanWordsConfigFromModules(
	modules: readonly PromptModule[],
	moduleOptions: ModuleOptions = {},
): BanWordsConfig {
	const hub = modules.find((m) => m.id === "hard-ban-words");
	const defs = hub?.defaultOptions ?? {};
	const opt = moduleOptions["hard-ban-words"] ?? {};
	const injectInPrompt =
		typeof opt.injectInPrompt === "boolean"
			? opt.injectInPrompt
			: typeof defs.injectInPrompt === "boolean"
				? defs.injectInPrompt
				: false;
	const rawAction = opt.onWriteAction ?? defs.onWriteAction ?? "warn";
	const onWriteAction: BanWordsAction =
		rawAction === "none" || rawAction === "warn" || rawAction === "reject" ? rawAction : "warn";
	const tierMode = asTierMode(opt.tierMode ?? defs.tierMode, "auto");
	const customWords = Array.isArray(opt.customWords)
		? normalizeWordList(opt.customWords)
		: normalizeWordList(defs.customWords);
	return { injectInPrompt, onWriteAction, tierMode, customWords };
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
	const wordTiers = new Map<string, BanWordTier>();
	const patternMap = new Map<string, Set<string>>();

	const addWord = (value: string, src: string, tier: BanWordTier): void => {
		const trimmed = value.trim();
		if (!trimmed) return;
		let set = wordMap.get(trimmed);
		if (!set) {
			set = new Set<string>();
			wordMap.set(trimmed, set);
		}
		set.add(src);
		const prevTier = wordTiers.get(trimmed);
		if (!prevTier || TIER_RANK[tier] < TIER_RANK[prevTier]) {
			wordTiers.set(trimmed, tier);
		}
	};

	const addPattern = (value: string, src: string): void => {
		const trimmed = value.trim();
		if (!trimmed) return;
		let set = patternMap.get(trimmed);
		if (!set) {
			set = new Set<string>();
			patternMap.set(trimmed, set);
		}
		set.add(src);
	};

	for (const preset of activePresets) {
		const hasTiered =
			preset.tieredWords.strict.length > 0 ||
			preset.tieredWords.repeat.length > 0 ||
			preset.tieredWords.frequent.length > 0;
		if (hasTiered) {
			for (const w of preset.tieredWords.strict) addWord(w, preset.label, "strict");
			for (const w of preset.tieredWords.repeat) addWord(w, preset.label, "repeat");
			for (const w of preset.tieredWords.frequent) addWord(w, preset.label, "frequent");
			for (const w of preset.words) {
				if (!wordMap.has(w.trim())) addWord(w, preset.label, "strict");
			}
		} else {
			for (const w of preset.words) addWord(w, preset.label, "strict");
		}
		for (const p of preset.patterns) addPattern(p, preset.label);
	}
	for (const w of config.customWords) {
		addWord(w, "自定义", "strict");
	}

	const isEnabled = activeSet.has("hard-ban-words") || activePresets.length > 0;
	return {
		isEnabled,
		injectInPrompt: config.injectInPrompt,
		onWriteAction: config.onWriteAction,
		tierMode: config.tierMode,
		customWords: config.customWords,
		activePresets: activePresets.map((p) => ({ id: p.id, label: p.label, count: p.words.length })),
		words: [...wordMap.keys()],
		patterns: [...patternMap.keys()],
		wordSources: wordMap,
		wordTiers,
		patternSources: patternMap,
	};
}

export function scanTextForBanWordHitsWithEffective(
	text: string | null | undefined,
	eff: EffectiveBanWords,
): BanWordHit[] {
	const body = String(text ?? "");
	if (!body || !eff.isEnabled || eff.words.length === 0) return [];

	const hits: BanWordHit[] = [];
	for (const w of eff.words) {
		const count = countOccurrences(body, w);
		if (count === 0) continue;
		const tier: BanWordTier = eff.tierMode === "auto" ? (eff.wordTiers.get(w) ?? "strict") : eff.tierMode;
		const threshold = BAN_WORD_TIER_THRESHOLDS[tier];
		if (count >= threshold) {
			hits.push({
				word: w,
				count,
				threshold,
				tier,
				sources: [...(eff.wordSources.get(w) ?? [])],
			});
		}
	}
	return hits;
}

export function scanTextForBanWordHitsFromModules(
	text: string | null | undefined,
	modules: readonly PromptModule[],
	moduleIds: readonly string[] = [],
	moduleOptions: ModuleOptions = {},
): BanWordHit[] {
	const body = String(text ?? "");
	if (!body) return [];
	const eff = resolveEffectiveBanWordsFromModules(modules, moduleIds, moduleOptions);
	return scanTextForBanWordHitsWithEffective(body, eff);
}

export function scanTextForBanWordsFromModules(
	text: string | null | undefined,
	modules: readonly PromptModule[],
	moduleIds: readonly string[] = [],
	moduleOptions: ModuleOptions = {},
): string[] {
	return scanTextForBanWordHitsFromModules(text, modules, moduleIds, moduleOptions).map((h) => h.word);
}

export function formatBanWordHitsText(hits: readonly BanWordHit[]): string {
	return hits.map((h) => `${h.word}(${h.count}次·${BAN_WORD_TIER_LABELS[h.tier]})`).join("、");
}

export function formatBanWordsListText(eff: EffectiveBanWords): string {
	const byTier: Record<BanWordTier, string[]> = { strict: [], repeat: [], frequent: [] };
	for (const w of eff.words) {
		const tier: BanWordTier = eff.tierMode === "auto" ? (eff.wordTiers.get(w) ?? "strict") : eff.tierMode;
		byTier[tier].push(w);
	}
	const lines: string[] = [];
	if (byTier.strict.length > 0) {
		lines.push(`- 严格禁止（出现即标）：${byTier.strict.join("、")}`);
	}
	if (byTier.repeat.length > 0) {
		lines.push(`- 2次以上禁止（同篇≥2次）：${byTier.repeat.join("、")}`);
	}
	if (byTier.frequent.length > 0) {
		lines.push(`- 多处使用禁止（同篇≥3次）：${byTier.frequent.join("、")}`);
	}
	if (eff.patterns.length > 0) {
		lines.push(`- 禁用句式：${eff.patterns.map((p) => `「${p}」`).join("、")}`);
	}
	return lines.join("\n");
}
