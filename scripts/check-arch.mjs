#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { analyzeSourceTree } from "./arch-rules.mjs";
import { collectTestText, findCoverageIssues } from "./coverage-rules.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC_DIR = path.join(ROOT, "src");
const DATA_DIR = path.join(ROOT, "data");

const EXPECTED_LOCALES = [
	"zh-CN", "zh-TW", "ja", "en", "vi", "es", "ru", "ko", "id",
	"hi", "bo", "mn", "ug", "fr", "th", "eo", "tr",
];

const errors = [];

function walk(dir, ext) {
	if (!fs.existsSync(dir)) return [];
	const out = [];
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		const full = path.join(dir, entry.name);
		if (entry.isDirectory()) out.push(...walk(full, ext));
		else if (entry.name.endsWith(ext)) out.push(full);
	}
	return out;
}

// 1. TypeScript layer boundaries, line count limit, imports/cycles, any/suppressions/console/TODO/empty catch
const sourceResult = analyzeSourceTree(SRC_DIR, ROOT);
errors.push(...sourceResult.errors);
const tsFiles = sourceResult.tsFiles;

// 2. Every runtime src module must be directly imported by a test; pure type modules are listed explicitly
errors.push(...findCoverageIssues(tsFiles, ROOT, collectTestText(path.join(ROOT, "test"))));

// 3. Validate JSON identity, subagent identity, craft base prompt, main presets, and modules
const identityPromptFile = path.join(DATA_DIR, "identity.json");
const subagentIdentityPromptFile = path.join(DATA_DIR, "subagent-identity.json");
const craftBasePromptFile = path.join(DATA_DIR, "craft-base.json");
const mainDir = path.join(DATA_DIR, "main");
const modDir = path.join(DATA_DIR, "modules");
const i18nDir = path.join(DATA_DIR, "i18n");

for (const [file, label] of [
	[identityPromptFile, "data/identity.json"],
	[subagentIdentityPromptFile, "data/subagent-identity.json"],
	[craftBasePromptFile, "data/craft-base.json"],
]) {
	if (!fs.existsSync(file)) {
		errors.push(`${label} is missing`);
	} else {
		try {
			const data = JSON.parse(fs.readFileSync(file, "utf8"));
			if (typeof data.content !== "string" || !data.content.trim()) {
				errors.push(`${label}: missing string 'content'`);
			}
		} catch (err) {
			errors.push(`${label}: invalid JSON (${err.message})`);
		}
	}
}

for (const file of walk(mainDir, ".json")) {
	const rel = path.relative(ROOT, file).replace(/\\/g, "/");
	try {
		const data = JSON.parse(fs.readFileSync(file, "utf8"));
		if (typeof data.id !== "string" || !data.id.trim()) errors.push(`${rel}: missing string 'id'`);
		if (typeof data.label !== "string" || !data.label.trim()) errors.push(`${rel}: missing string 'label'`);
		if (typeof data.content !== "string" || !data.content.trim()) errors.push(`${rel}: missing string 'content'`);
	} catch (err) {
		errors.push(`${rel}: invalid JSON (${err.message})`);
	}
}

for (const file of walk(modDir, ".json")) {
	const rel = path.relative(ROOT, file).replace(/\\/g, "/");
	try {
		const data = JSON.parse(fs.readFileSync(file, "utf8"));
		if (typeof data.id !== "string" || !data.id.trim()) errors.push(`${rel}: missing string 'id'`);
		if (typeof data.label !== "string" || !data.label.trim()) errors.push(`${rel}: missing string 'label'`);
		if (typeof data.summary !== "string" || !data.summary.trim()) errors.push(`${rel}: missing string 'summary'`);
		if (data.type === "ban-words-preset") {
			if (data.editable !== false) errors.push(`${rel}: ban-words-preset must set editable: false`);
			if (data.target !== "hard-ban-words") errors.push(`${rel}: ban-words-preset must target 'hard-ban-words'`);
			if (!Array.isArray(data.words) || data.words.length === 0) errors.push(`${rel}: ban-words-preset needs non-empty words[]`);
		}
	} catch (err) {
		errors.push(`${rel}: invalid JSON (${err.message})`);
	}
}

// 4. Validate all 17 i18n JSON files: full key parity with zh-CN, placeholder parity, no empty/unknown/CJK leaks
const CJK_FREE_LOCALES = new Set(["en", "vi", "es", "ru", "ko", "id", "hi", "bo", "mn", "ug", "fr", "th", "eo", "tr"]);
const placeholdersOf = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");
let zhDict = null;
const zhPath = path.join(i18nDir, "zh-CN.json");
if (!fs.existsSync(zhPath)) {
	errors.push("data/i18n/zh-CN.json is missing");
} else {
	try {
		const parsed = JSON.parse(fs.readFileSync(zhPath, "utf8"));
		if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
			errors.push("data/i18n/zh-CN.json: must be a JSON object");
		} else {
			zhDict = parsed;
		}
	} catch (err) {
		errors.push(`data/i18n/zh-CN.json: invalid JSON (${err.message})`);
	}
}
if (zhDict) {
	const zhKeys = Object.keys(zhDict);
	const zhKeySet = new Set(zhKeys);
	for (const code of EXPECTED_LOCALES) {
		const file = path.join(i18nDir, `${code}.json`);
		if (!fs.existsSync(file)) {
			errors.push(`Missing locale file: data/i18n/${code}.json`);
			continue;
		}
		try {
			const dict = JSON.parse(fs.readFileSync(file, "utf8"));
			if (!dict || typeof dict !== "object" || Array.isArray(dict)) {
				errors.push(`data/i18n/${code}.json: must be a JSON object`);
				continue;
			}
			for (const [k, v] of Object.entries(dict)) {
				if (!zhKeySet.has(k)) errors.push(`data/i18n/${code}.json: unknown key '${k}'`);
				if (typeof v !== "string" || v.trim().length === 0) errors.push(`data/i18n/${code}.json: empty value for '${k}'`);
			}
			for (const key of zhKeys) {
				if (!(key in dict)) {
					errors.push(`data/i18n/${code}.json: missing required key '${key}'`);
					continue;
				}
				const value = dict[key];
				if (typeof value !== "string") continue;
				if (placeholdersOf(value) !== placeholdersOf(zhDict[key])) {
					errors.push(`data/i18n/${code}.json: placeholder mismatch for '${key}'`);
				}
				if (CJK_FREE_LOCALES.has(code) && /[\u3400-\u9fff]/.test(value)) {
					errors.push(`data/i18n/${code}.json: untranslated CJK in '${key}'`);
				}
			}
		} catch (err) {
			errors.push(`data/i18n/${code}.json: invalid JSON (${err.message})`);
		}
	}
}

// 4b. I18N_KEYS type union must match zh-CN keys; every used key must exist and every key must be used
const i18nKeysFile = path.join(SRC_DIR, "core", "i18n-keys.ts");
if (zhDict) {
	const zhKeys = Object.keys(zhDict);
	const zhKeySet = new Set(zhKeys);
	if (!fs.existsSync(i18nKeysFile)) {
		errors.push("src/core/i18n-keys.ts is missing");
	} else {
		const text = fs.readFileSync(i18nKeysFile, "utf8");
		const block = text.match(/I18N_KEYS\s*=\s*\[([\s\S]*?)\]/);
		if (!block) {
			errors.push("src/core/i18n-keys.ts: I18N_KEYS array not found");
		} else {
			const declared = [...block[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
			const declaredSet = new Set(declared);
			if (declaredSet.size !== declared.length) errors.push("src/core/i18n-keys.ts: duplicate keys in I18N_KEYS");
			for (const key of zhKeys) {
				if (!declaredSet.has(key)) errors.push(`src/core/i18n-keys.ts: missing key '${key}'`);
			}
			for (const key of declared) {
				if (!zhKeySet.has(key)) errors.push(`src/core/i18n-keys.ts: unknown key '${key}'`);
			}
		}
	}
}

function findCjkOutsideComments(code) {
	const hits = [];
	let i = 0;
	let line = 1;
	let state = "code";
	const n = code.length;
	const isCjk = (ch) => /[\u3000-\u303f\u3400-\u9fff\uff00-\uffef]/.test(ch);
	while (i < n) {
		const ch = code[i];
		const next = code[i + 1];
		if (state === "code") {
			if (ch === "/" && next === "/") {
				state = "line";
				i += 2;
				continue;
			}
			if (ch === "/" && next === "*") {
				state = "block";
				i += 2;
				continue;
			}
			if (ch === "'" || ch === '"' || ch === "`") {
				state = ch;
				i++;
				continue;
			}
			if (ch === "\n") line++;
			if (isCjk(ch)) hits.push(line);
			i++;
			continue;
		}
		if (state === "line") {
			if (ch === "\n") {
				state = "code";
				line++;
			}
			i++;
			continue;
		}
		if (state === "block") {
			if (ch === "*" && next === "/") {
				state = "code";
				i += 2;
				continue;
			}
			if (ch === "\n") line++;
			i++;
			continue;
		}
		if (ch === "\\") {
			i += 2;
			continue;
		}
		if (ch === state) {
			state = "code";
			i++;
			continue;
		}
		if (ch === "\n") line++;
		if (isCjk(ch)) hits.push(line);
		i++;
	}
	return hits;
}

if (zhDict) {
	const zhKeys = Object.keys(zhDict);
	const zhKeySet = new Set(zhKeys);
	const usedKeys = new Set();
	let sourceAll = "";
	for (const file of tsFiles) {
		const rel = path.relative(ROOT, file).replace(/\\/g, "/");
		const code = fs.readFileSync(file, "utf8");
		if (rel === "src/core/i18n-keys.ts") continue;
		sourceAll += code + "\n";
		const callRe = /\b(?:t|ctx\.t|params\.t|this\.t|deps\.t|host\.t|overlays\.t)\(\s*["']([A-Za-z0-9_.-]+)["']/g;
		let m;
		while ((m = callRe.exec(code)) !== null) {
			if (!zhKeySet.has(m[1])) errors.push(`${rel}: uses unknown i18n key '${m[1]}'`);
		}
		if (rel.startsWith("src/ui/")) {
			for (const line of findCjkOutsideComments(code)) {
				errors.push(`${rel}:${line}: hardcoded CJK in UI source; move copy into data/i18n`);
			}
		}
	}
	for (const key of zhKeys) {
		if (sourceAll.includes(`"${key}"`) || sourceAll.includes(`'${key}'`) || sourceAll.includes(`\`${key}\``)) {
			usedKeys.add(key);
		}
	}
	const dynamicPrefixes = ["cmd_", "perm_", "permDesc_", "tier_", "action_", "thinkingDisplay_", "hookEvent_", "hookEventDesc_", "ask."];
	for (const prefix of dynamicPrefixes) {
		if (sourceAll.includes(`${prefix}\${`)) {
			for (const key of zhKeys) {
				if (key.startsWith(prefix)) usedKeys.add(key);
			}
		}
	}
	for (const key of zhKeys) {
		if (!usedKeys.has(key)) errors.push(`Unused i18n key '${key}' (not referenced by src)`);
	}
}

// 5. Validate data/providers.json covers all 18 groups with valid entries
const REQUIRED_PROVIDER_GROUPS = [
	"deepseek", "mimo", "minimax", "glm", "bailian", "kimi",
	"stepfun", "openrouter", "siliconflow", "opencode", "tencent", "gemini",
	"volcengine", "ollama", "lmstudio", "magpie", "ccswitch", "custom",
];
const VALID_APIS = new Set(["openai-completions", "openai-responses", "anthropic-messages", "google-generative-ai"]);
const VALID_MODES = new Set(["api", "subscription", "local", "gateway", "custom"]);
const providersPath = path.join(DATA_DIR, "providers.json");
if (!fs.existsSync(providersPath)) {
	errors.push("data/providers.json is missing");
} else {
	try {
		const presets = JSON.parse(fs.readFileSync(providersPath, "utf8"));
		if (!Array.isArray(presets)) {
			errors.push("data/providers.json: must be a JSON array");
		} else {
			const seenIds = new Set();
			const seenGroups = new Set();
			for (const p of presets) {
				if (!p || typeof p.presetId !== "string" || !p.presetId.trim()) errors.push("data/providers.json: missing presetId");
				else if (seenIds.has(p.presetId)) errors.push(`data/providers.json: duplicate presetId '${p.presetId}'`);
				else seenIds.add(p.presetId);
				if (typeof p?.group === "string") seenGroups.add(p.group);
				if (!VALID_APIS.has(p?.api)) errors.push(`data/providers.json (${p?.presetId}): invalid api '${p?.api}'`);
				if (!VALID_MODES.has(p?.mode)) errors.push(`data/providers.json (${p?.presetId}): invalid mode '${p?.mode}'`);
				if (typeof p?.label !== "string" || !p.label.trim()) errors.push(`data/providers.json (${p?.presetId}): missing label`);
			}
			for (const g of REQUIRED_PROVIDER_GROUPS) {
				if (!seenGroups.has(g)) errors.push(`data/providers.json: missing required group '${g}'`);
			}
		}
	} catch (err) {
		errors.push(`data/providers.json: invalid JSON (${err.message})`);
	}
}

// 6. Validate built-in skills under data/skills/ (must NOT include external yoop skill)
const skillsDir = path.join(DATA_DIR, "skills");
if (fs.existsSync(path.join(skillsDir, "yoop"))) {
	errors.push("data/skills/yoop must NOT exist; keep external yoop skill under external-skill/yoop/");
}
if (fs.existsSync(skillsDir)) {
	for (const entry of fs.readdirSync(skillsDir, { withFileTypes: true })) {
		if (!entry.isDirectory()) continue;
		const skillMd = path.join(skillsDir, entry.name, "SKILL.md");
		const rel = path.relative(ROOT, skillMd).replace(/\\/g, "/");
		if (!fs.existsSync(skillMd)) {
			errors.push(`data/skills/${entry.name}: missing SKILL.md`);
			continue;
		}
		const raw = fs.readFileSync(skillMd, "utf8");
		const fm = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
		if (!fm) {
			errors.push(`${rel}: missing YAML frontmatter`);
			continue;
		}
		if (!/^name\s*:\s*\S+/m.test(fm[1])) errors.push(`${rel}: frontmatter missing 'name'`);
		if (!/^description\s*:\s*\S+/m.test(fm[1])) errors.push(`${rel}: frontmatter missing 'description'`);
	}
}

// 7. Validate external skills under external-skill/ (Claude Agent Skills spec)
const externalSkillsDir = path.join(ROOT, "external-skill");
if (fs.existsSync(externalSkillsDir)) {
	for (const entry of fs.readdirSync(externalSkillsDir, { withFileTypes: true })) {
		if (!entry.isDirectory()) continue;
		const skillMd = path.join(externalSkillsDir, entry.name, "SKILL.md");
		const rel = path.relative(ROOT, skillMd).replace(/\\/g, "/");
		if (!fs.existsSync(skillMd)) {
			errors.push(`external-skill/${entry.name}: missing SKILL.md`);
			continue;
		}
		const raw = fs.readFileSync(skillMd, "utf8");
		const lines = raw.split(/\r?\n/);
		if (lines.length > 500) errors.push(`${rel}: ${lines.length} lines exceeds Claude Skill max 500`);
		const fm = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
		if (!fm) {
			errors.push(`${rel}: missing YAML frontmatter`);
			continue;
		}
		const nameMatch = fm[1].match(/^name\s*:\s*["']?([^"'\r\n]+)["']?/m);
		if (!nameMatch || nameMatch[1].trim() !== entry.name) {
			errors.push(`${rel}: frontmatter 'name' must match directory '${entry.name}'`);
		}
		if (!/^description\s*:\s*\S+/m.test(fm[1])) {
			errors.push(`${rel}: frontmatter missing 'description'`);
		}
	}
}

if (errors.length > 0) {
	console.error(`Architecture check failed (${errors.length} issue${errors.length > 1 ? "s" : ""}):`);
	for (const err of errors) console.error(`  - ${err}`);
	process.exit(1);
}

console.log(`Architecture check passed (${tsFiles.length} TS files, ${EXPECTED_LOCALES.length} locales).`);
