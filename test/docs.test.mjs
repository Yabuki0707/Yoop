import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const ROOT = path.resolve(".");
const { SLASH_COMMANDS } = await import("../dist/ui/commands.js");

function read(rel) {
	return fs.readFileSync(path.join(ROOT, rel), "utf8");
}

function readmeFiles() {
	const dir = path.join(ROOT, "docs", "readme");
	return ["README.md", ...fs.readdirSync(dir).filter((n) => /^README\..+\.md$/.test(n)).sort().map((n) => `docs/readme/${n}`)];
}

test("every README documents the real slash-command count", () => {
	for (const rel of readmeFiles()) {
		const line = read(rel)
			.split(/\r?\n/)
			.find((l) => l.includes("<summary><b>⌨️"));
		assert.ok(line, `${rel}: missing slash command summary`);
		assert.ok(line.includes(String(SLASH_COMMANDS.length)), `${rel}: summary missing count ${SLASH_COMMANDS.length}: ${line}`);
		assert.equal(/\b19\b|19\s|（19|\(19/.test(line), false, `${rel}: stale command count: ${line}`);
	}
});

test("usage.md covers all slash commands, headless flags, and env vars from source", () => {
	const usage = read("docs/usage.md");
	for (const name of SLASH_COMMANDS) {
		assert.ok(usage.includes(`/${name}`), `usage.md must document /${name}`);
	}
	for (const flag of ["--print", "-p", "--json", "--mode", "--model", "--thinking", "--session", "--project"]) {
		assert.ok(usage.includes(flag), `usage.md must document ${flag}`);
	}
	assert.equal(/没有.*--print|没有.*`-p`/.test(usage), false, "usage.md must not deny headless mode");
	assert.equal(/yoop 0\.1\.0/.test(usage), false, "usage.md must not hardcode a stale version example");
	for (const envVar of [
		"YOOP_HOME",
		"YOOP_LANG",
		"YOOP_SHARED_SKILLS_DIR",
		"YOOP_PI_DIR",
		"PI_CODING_AGENT_DIR",
		"EDITOR",
		"NO_COLOR",
		"YOOP_DEBUG_KEYS",
		"TAVILY_API_KEY",
		"DEEPSEEK_API_KEY",
	]) {
		assert.ok(usage.includes(envVar), `usage.md must document ${envVar}`);
	}
});

test("docs list all bundled default skills and project config has no permission field", () => {
	const skills = fs.readdirSync(path.join(ROOT, "data", "skills"), { withFileTypes: true }).filter((e) => e.isDirectory());
	assert.equal(skills.length, 5);
	for (const rel of ["docs/README.md", "docs/customization.md"]) {
		const text = read(rel);
		for (const skill of skills) {
			assert.ok(text.includes(skill.name), `${rel} must mention bundled skill ${skill.name}`);
		}
	}
	for (const rel of ["docs/customization.md", "external-skill/yoop/references/project-config.md"]) {
		assert.equal(read(rel).includes('"permission": "ask"'), false, `${rel} must not teach ignored project permission`);
	}
	const skill = read("external-skill/yoop/SKILL.md");
	assert.ok(skill.includes("minimal"), "external skill --thinking list must include minimal");
});

test("AGENTS.md is the single rule source and documents new gates + entry layer", () => {
	const agents = read("AGENTS.md");
	const architecture = read("docs/architecture.md");
	for (const text of ["Ctrl+C", "18 provider groups", "SKILL.md", "console.*", "TODO", "empty `catch`", "import cycles", "Entry"]) {
		assert.ok(agents.includes(text), `AGENTS.md must document ${text}`);
	}
	assert.ok(architecture.includes("../AGENTS.md"), "architecture.md must point to AGENTS.md as the single source");
	assert.ok(architecture.includes("Irreducible Product Invariants"), "architecture.md must reference AGENTS.md invariants");
	assert.ok(architecture.includes("Ctrl+C"), "architecture.md must mention the Ctrl+C invariant");
	assert.equal(architecture.includes("## 不可违背的产品红线\n\n1."), false, "architecture.md must not keep a second numbered rule list");
	assert.ok(architecture.includes("CHANGELOG.md"), "architecture.md release list must match package.json files[]");
	assert.ok(agents.includes("npm run check-release") || read("package.json").includes("check:release"));
});
