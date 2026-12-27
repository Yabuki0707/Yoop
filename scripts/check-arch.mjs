#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC_DIR = path.join(ROOT, "src");
const DATA_DIR = path.join(ROOT, "data");

const MAX_LINES_PER_FILE = 380;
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

function getLayer(relPath) {
	const norm = relPath.replace(/\\/g, "/");
	if (norm.startsWith("src/core/")) return "core";
	if (norm.startsWith("src/agent/")) return "agent";
	if (norm.startsWith("src/ui/")) return "ui";
	return "entry";
}

function extractRelativeImports(code) {
	const results = [];
	const re = /(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?["'](\.[^"']+)["']/g;
	let m;
	while ((m = re.exec(code)) !== null) {
		results.push(m[1]);
	}
	return results;
}

// 1. No stray legacy .mjs files in src/
for (const file of walk(SRC_DIR, ".mjs")) {
	errors.push(`Legacy JS file left in src/: ${path.relative(ROOT, file)}`);
}

// 2. TypeScript layer boundaries, line count limit, no explicit any / suppressions
const tsFiles = walk(SRC_DIR, ".ts");
if (tsFiles.length === 0) {
	errors.push("No .ts files found under src/");
}

for (const file of tsFiles) {
	const rel = path.relative(ROOT, file).replace(/\\/g, "/");
	const code = fs.readFileSync(file, "utf8");
	const lines = code.split(/\r?\n/);

	if (lines.length > MAX_LINES_PER_FILE) {
		errors.push(`${rel}: ${lines.length} lines exceeds max ${MAX_LINES_PER_FILE}`);
	}

	const layer = getLayer(rel);
	for (const spec of extractRelativeImports(code)) {
		const resolved = path.resolve(path.dirname(file), spec.replace(/\.js$/, ".ts"));
		const targetRel = path.relative(ROOT, resolved).replace(/\\/g, "/");
		const targetLayer = getLayer(targetRel);

		if (layer === "core" && (targetLayer === "agent" || targetLayer === "ui")) {
			errors.push(`Layer violation: ${rel} (core) must not import ${targetRel} (${targetLayer})`);
		}
		if (layer === "agent" && targetLayer === "ui") {
			errors.push(`Layer violation: ${rel} (agent) must not import ${targetRel} (ui)`);
		}
	}

	for (let i = 0; i < lines.length; i++) {
		const line = lines[i];
		if (/@ts-ignore|@ts-expect-error|@ts-nocheck/.test(line)) {
			errors.push(`${rel}:${i + 1}: forbidden TypeScript suppression directive`);
		}
		if (/\bas\s+any\b|:\s*any\b|<any>/.test(line)) {
			errors.push(`${rel}:${i + 1}: forbidden explicit 'any' type`);
		}
	}
}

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

// 4. Validate all 17 i18n JSON files: full parity on primary locales, core keys + zero unknown/empty on all
const PRIMARY_LOCALES = new Set(["zh-CN", "zh-TW", "en"]);
const CORE_I18N_KEYS = [
	"tagline", "headerHint", "unbound", "escQuit", "busy", "thinking", "noModel",
	"cmd_model", "cmd_mode", "cmd_prompt", "cmd_agents", "cmd_project", "cmd_setting",
	"cmd_new", "cmd_help", "cmd_quit", "selectProject", "switchProject", "permission",
	"perm_readonly", "perm_ask", "perm_auto", "prompt", "mainPreset", "modules",
	"tastePrompt", "themePrompt", "preview", "enabled", "disabled", "status", "summary",
	"appliedContent", "cotLanguage", "viewFullContent", "editFile", "settings",
	"uiLanguage", "defaultPerm", "paths", "on", "off", "allowEdit", "allow", "deny",
	"agents", "saved", "interrupted", "help",
];

const zhPath = path.join(i18nDir, "zh-CN.json");
if (!fs.existsSync(zhPath)) {
	errors.push("data/i18n/zh-CN.json is missing");
} else {
	const zhKeys = Object.keys(JSON.parse(fs.readFileSync(zhPath, "utf8")));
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
				if (typeof v !== "string" || v.length === 0) errors.push(`data/i18n/${code}.json: empty value for '${k}'`);
			}
			const required = PRIMARY_LOCALES.has(code) ? zhKeys : CORE_I18N_KEYS;
			for (const key of required) {
				if (typeof dict[key] !== "string" || dict[key].length === 0) {
					errors.push(`data/i18n/${code}.json: missing required key '${key}'`);
				}
			}
		} catch (err) {
			errors.push(`data/i18n/${code}.json: invalid JSON (${err.message})`);
		}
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
