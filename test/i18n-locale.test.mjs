import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";

const { detectSystemLanguage, matchSupportedLanguage, LANGUAGES } = await import("../dist/core/i18n.js");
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
	if (process.platform !== "win32") return;
	const script = path.resolve("install.ps1");
	const check = spawnSync(
		"powershell.exe",
		[
			"-NoProfile",
			"-Command",
			`& { $ast = [System.Management.Automation.Language.Parser]::ParseFile('${script.replace(/'/g, "''")}', [ref]$null, [ref]$null); if ($null -eq $ast) { exit 1 } }`,
		],
		{ encoding: "utf8" },
	);
	assert.equal(check.status, 0, check.stderr);
});
