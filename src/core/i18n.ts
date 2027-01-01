import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { LanguageCode, LanguageMeta } from "./types.js";
import type { I18nKey } from "./i18n-keys.js";

export type { I18nKey } from "./i18n-keys.js";
export type TranslateVars = Record<string, string | number>;
export type TranslateFn = (key: I18nKey, vars?: TranslateVars) => string;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const I18N_DIR = path.resolve(__dirname, "..", "..", "data", "i18n");

export const LANGUAGES: readonly LanguageMeta[] = [
	{ code: "zh-CN", nativeName: "简体中文", promptName: "简体中文" },
	{ code: "zh-TW", nativeName: "繁體中文", promptName: "繁體中文" },
	{ code: "ja", nativeName: "日本語", promptName: "日本語" },
	{ code: "en", nativeName: "English", promptName: "English" },
	{ code: "vi", nativeName: "Tiếng Việt", promptName: "Tiếng Việt (Vietnamese)" },
	{ code: "es", nativeName: "Español", promptName: "Español (Spanish)" },
	{ code: "ru", nativeName: "Русский", promptName: "Русский (Russian)" },
	{ code: "ko", nativeName: "한국어", promptName: "한국어 (Korean)" },
	{ code: "id", nativeName: "Bahasa Indonesia", promptName: "Bahasa Indonesia" },
	{ code: "hi", nativeName: "हिन्दी", promptName: "हिन्दी (Hindi)" },
	{ code: "bo", nativeName: "བོད་ཡིག", promptName: "བོད་ཡིག (Tibetan)" },
	{ code: "mn", nativeName: "Монгол", promptName: "Монгол (Mongolian)" },
	{ code: "ug", nativeName: "ئۇيغۇرچە", promptName: "ئۇيغۇرچە (Uyghur)" },
	{ code: "fr", nativeName: "Français", promptName: "Français (French)" },
	{ code: "th", nativeName: "ไทย", promptName: "ไทย (Thai)" },
	{ code: "eo", nativeName: "Esperanto", promptName: "Esperanto" },
	{ code: "tr", nativeName: "Türkçe", promptName: "Türkçe (Turkish)" },
];

const DEFAULT_LANG: LanguageMeta = LANGUAGES[0]!;
const localeCache = new Map<LanguageCode, Record<string, string>>();

function normalizeLocaleTag(raw: string | undefined): string {
	if (!raw) return "";
	return raw.trim().split(".")[0]!.split("@")[0]!.replace(/_/g, "-").toLowerCase();
}

export function matchSupportedLanguage(raw: string | undefined): LanguageCode | null {
	const tag = normalizeLocaleTag(raw);
	if (!tag || tag === "c" || tag === "posix") return null;
	if (tag === "zh-tw" || tag === "zh-hk" || tag === "zh-mo" || tag.includes("hant")) return "zh-TW";
	if (tag === "zh" || tag.startsWith("zh-")) return "zh-CN";
	const exact = LANGUAGES.find((l) => l.code.toLowerCase() === tag);
	if (exact) return exact.code;
	const primary = tag.split("-")[0]!;
	const byPrimary = LANGUAGES.find((l) => l.code.toLowerCase() === primary);
	return byPrimary ? byPrimary.code : null;
}

export function detectSystemLanguage(
	env: NodeJS.ProcessEnv = process.env,
	intlLocale?: string,
): LanguageCode {
	const candidates: Array<string | undefined> = [
		env.YOOP_LANG,
		env.LC_ALL,
		env.LC_MESSAGES,
		env.LANG,
	];
	if (intlLocale !== undefined) {
		candidates.push(intlLocale);
	} else {
		try {
			candidates.push(Intl.DateTimeFormat().resolvedOptions().locale);
		} catch {
			// Ignore Intl resolution failures and fall back to default.
		}
	}
	for (const candidate of candidates) {
		const matched = matchSupportedLanguage(candidate);
		if (matched) return matched;
	}
	return "zh-CN";
}

function loadLocaleDict(code: LanguageCode): Record<string, string> {
	const cached = localeCache.get(code);
	if (cached) return cached;
	const filePath = path.join(I18N_DIR, `${code}.json`);
	if (!fs.existsSync(filePath)) throw new Error(`Missing locale dictionary: ${filePath}`);
	let parsed: Record<string, unknown>;
	try {
		parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as Record<string, unknown>;
	} catch (err) {
		throw new Error(`Invalid locale dictionary ${code}.json: ${err instanceof Error ? err.message : String(err)}`);
	}
	const clean: Record<string, string> = {};
	for (const [k, v] of Object.entries(parsed)) {
		if (typeof v === "string") clean[k] = v;
	}
	localeCache.set(code, clean);
	return clean;
}

export function getLanguageMeta(code: string | undefined): LanguageMeta {
	return LANGUAGES.find((l) => l.code === code) ?? DEFAULT_LANG;
}

function interpolate(raw: string, vars?: TranslateVars): string {
	return raw.replace(/\{(\w+)\}/g, (_match, name: string) => {
		if (!vars || !(name in vars)) throw new Error(`Missing i18n variable '${name}'`);
		return String(vars[name]);
	});
}

export function t(lang: LanguageCode | undefined, key: I18nKey, vars?: TranslateVars): string {
	const meta = getLanguageMeta(lang);
	const raw = loadLocaleDict(meta.code)[key];
	if (raw === undefined) throw new Error(`Missing i18n key '${key}' in locale '${meta.code}'`);
	return interpolate(raw, vars);
}
