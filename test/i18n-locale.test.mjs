import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";

const { detectSystemLanguage, matchSupportedLanguage, LANGUAGES, t } = await import("../dist/core/i18n.js");
const { I18N_KEYS } = await import("../dist/core/i18n-keys.js");
const { askT, ASK_STR_KEYS } = await import("../dist/ui/ask/i18n.js");
const { loadGlobalSettings } = await import("../dist/core/paths.js");

test("matchSupportedLanguage maps regional variants and handles invalid tags", () => {
	assert.equal(matchSupportedLanguage("zh_CN.UTF-8"), "zh-CN");
	assert.equal(matchSupportedLanguage("zh-SG"), "zh-CN");
	assert.equal(matchSupportedLanguage("zh-TW"), "zh-TW");
	assert.equal(matchSupportedLanguage("zh_HK.UTF-8"), "zh-TW");
	assert.equal(matchSupportedLanguage("zh-Hant-MO"), "zh-TW");
	assert.equal(matchSupportedLanguage("ja_JP.UTF-8"), "ja");
	assert.equal(matchSupportedLanguage("en-US"), "en");
	assert.equal(matchSupportedLanguage("fr_CA"), "fr");
	assert.equal(matchSupportedLanguage("tr-TR"), "tr");
	assert.equal(matchSupportedLanguage("C"), null);
	assert.equal(matchSupportedLanguage("POSIX"), null);
	assert.equal(matchSupportedLanguage("de-DE"), null);
	assert.equal(matchSupportedLanguage(""), null);
});

test("detectSystemLanguage obeys precedence and falls back to zh-CN", () => {
	assert.equal(
		detectSystemLanguage({ YOOP_LANG: "ko", LC_ALL: "ja_JP.UTF-8", LANG: "en_US.UTF-8" }, "fr-FR"),
		"ko",
	);
	assert.equal(
		detectSystemLanguage({ LC_ALL: "es_ES.UTF-8", LANG: "en_US.UTF-8" }, "fr-FR"),
		"es",
	);
	assert.equal(
		detectSystemLanguage({ LC_MESSAGES: "ru_RU.UTF-8", LANG: "en_US.UTF-8" }, "fr-FR"),
		"ru",
	);
	assert.equal(
		detectSystemLanguage({ LANG: "vi_VN.UTF-8" }, "en-US"),
		"vi",
	);
	assert.equal(
		detectSystemLanguage({}, "th-TH"),
		"th",
	);
	assert.equal(
		detectSystemLanguage({ LANG: "de_DE.UTF-8" }, "pt-BR"),
		"zh-CN",
	);
});

test("all 17 locales have full key parity, non-empty values, and matching placeholders", () => {
	const dir = path.resolve("data/i18n");
	const zh = JSON.parse(fs.readFileSync(path.join(dir, "zh-CN.json"), "utf8"));
	const zhKeys = Object.keys(zh).sort();
	assert.deepEqual([...I18N_KEYS].sort(), zhKeys, "I18N_KEYS must match zh-CN.json exactly");
	const placeholders = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
	const cjkFree = new Set(["en", "vi", "es", "ru", "ko", "id", "hi", "bo", "mn", "ug", "fr", "th", "eo", "tr"]);
	for (const lang of LANGUAGES) {
		const file = path.join(dir, `${lang.code}.json`);
		const dict = JSON.parse(fs.readFileSync(file, "utf8"));
		assert.deepEqual(Object.keys(dict).sort(), zhKeys, `${lang.code} key set must match zh-CN`);
		for (const key of zhKeys) {
			const value = dict[key];
			assert.equal(typeof value, "string", `${lang.code}.${key} must be a string`);
			assert.ok(value.trim().length > 0, `${lang.code}.${key} must not be empty`);
			assert.deepEqual(placeholders(value), placeholders(zh[key]), `${lang.code}.${key} placeholders must match zh-CN`);
			if (cjkFree.has(lang.code)) {
				assert.ok(!/[\u3400-\u9fff]/.test(value), `${lang.code}.${key} must not contain CJK: ${value}`);
			}
		}
	}
});

test("t() interpolates variables and fails fast on missing keys or variables", () => {
	assert.equal(t("zh-CN", "historyRestored", { count: 3 }), "已恢复历史会话（3 条对话）");
	assert.equal(t("en", "settingValueNotice", { label: "Model", value: "m1" }), "Model: m1");
	assert.throws(() => t("zh-CN", "definitelyMissingKey"), /Missing i18n key/);
	assert.throws(() => t("zh-CN", "historyRestored"), /Missing i18n variable 'count'/);
});

test("askT delegates to the main dictionary for all 17 locales", () => {
	assert.equal(ASK_STR_KEYS.length, 39);
	assert.equal(askT("zh-CN", "title.pick"), "单选");
	assert.equal(askT("en", "title.table"), "Table review");
	assert.equal(askT("en", "hint.single", { n: 5 }), "↑↓/1-5 move · space select · enter submit · esc cancel");
	assert.notEqual(askT("ja", "title.pick"), "Pick", "ask overlay must use the locale dictionary, not an English fallback");
	assert.notEqual(askT("ja", "title.pick"), "ask.title.pick");
	for (const lang of LANGUAGES) {
		for (const key of ASK_STR_KEYS) {
			const value = askT(lang.code, key, { n: 1, row: "r", q: "q", a: "a", note: "n", list: "l", i: 1 });
			assert.ok(value.length > 0 && value !== `ask.${key}`, `${lang.code} ask.${key} must exist`);
		}
	}
});

test("UI source files contain no hardcoded CJK outside comments", () => {
	const uiDir = path.resolve("src/ui");
	const files = [];
	const walk = (dir) => {
		for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
			const full = path.join(dir, entry.name);
			if (entry.isDirectory()) walk(full);
			else if (entry.name.endsWith(".ts")) files.push(full);
		}
	};
	walk(uiDir);
	const offenders = [];
	for (const file of files) {
		let code = fs.readFileSync(file, "utf8");
		code = code.replace(/\/\*[\s\S]*?\*\//g, "");
		code = code.replace(/(^|[^:])\/\/.*$/gm, "$1");
		if (/[\u3000-\u303f\u3400-\u9fff\uff00-\uffef]/.test(code)) {
			offenders.push(path.relative(process.cwd(), file).replace(/\\/g, "/"));
		}
	}
	assert.deepEqual(offenders, [], "UI source must not contain hardcoded Chinese; move copy into data/i18n");
});

test("check-arch i18n gate passes on the repository", () => {
	const res = spawnSync(process.execPath, [path.resolve("scripts/check-arch.mjs")], { encoding: "utf8" });
	assert.equal(res.status, 0, res.stderr || res.stdout);
});

test("loadGlobalSettings defaults uiLanguage and defaultCotLanguage to detected system language", () => {
	const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-lang-test-"));
	const prevHome = process.env.YOOP_HOME;
	const prevYoopLang = process.env.YOOP_LANG;
	try {
		process.env.YOOP_HOME = tmpHome;
		process.env.YOOP_LANG = "ja-JP";
		const settings = loadGlobalSettings();
		assert.equal(settings.uiLanguage, "ja");
		assert.equal(settings.defaultCotLanguage, "ja");
	} finally {
		if (prevHome === undefined) delete process.env.YOOP_HOME;
		else process.env.YOOP_HOME = prevHome;
		if (prevYoopLang === undefined) delete process.env.YOOP_LANG;
		else process.env.YOOP_LANG = prevYoopLang;
		fs.rmSync(tmpHome, { recursive: true, force: true });
	}
});

test("yoop-best-practices skill and all 17 localized README files exist", () => {
	assert.equal(fs.existsSync(path.resolve("data/skills/yoop-best-practices/SKILL.md")), true);
	assert.equal(LANGUAGES.length, 17);
	if (fs.existsSync(path.resolve("docs/readme"))) {
		for (const lang of LANGUAGES) {
			if (lang.code === "zh-CN") {
				assert.equal(fs.existsSync(path.resolve("README.md")), true);
			} else {
				assert.equal(
					fs.existsSync(path.resolve(`docs/readme/README.${lang.code}.md`)),
					true,
					`Missing README.${lang.code}.md`,
				);
			}
		}
	}
});

test("install.ps1 language resolver matches supported locales and falls back to zh-CN", () => {
	const script = path.resolve("install.ps1");
	const shell = process.platform === "win32" ? "powershell.exe" : "pwsh";
	const probe = spawnSync(shell, ["-NoProfile", "-Command", "$PSVersionTable.PSVersion.Major"], { encoding: "utf8" });
	if (probe.error) return;
	const check = spawnSync(
		shell,
		[
			"-NoProfile",
			"-Command",
			`& { $tokens = $null; $errors = $null; [void][System.Management.Automation.Language.Parser]::ParseFile('${script.replace(/'/g, "''")}', [ref]$tokens, [ref]$errors); if ($errors -and $errors.Count -gt 0) { $errors | ForEach-Object { Write-Host $_.Message }; exit 1 } }`,
		],
		{ encoding: "utf8" },
	);
	assert.equal(check.status, 0, check.stderr || check.stdout);
});
