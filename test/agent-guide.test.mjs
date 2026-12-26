import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const {
	buildExternalAgentPrompt,
	getExternalYoopSkillDir,
	getYoopPackageRoot,
} = await import("../dist/core/agent-guide.js");
const { parseSkillFrontmatter } = await import("../dist/core/skills.js");
const { SLASH_COMMANDS, dispatchSlashCommand } = await import("../dist/ui/commands.js");

test("external-skill/yoop follows Claude Skill spec, stays outside data/skills, and splits overview doc", () => {
	const root = getYoopPackageRoot();
	const skillDir = getExternalYoopSkillDir(root);
	const skillMd = path.join(skillDir, "SKILL.md");
	const overviewMd = path.join(skillDir, "references", "overview.md");

	// Must NOT be inside data/skills/
	assert.equal(fs.existsSync(path.join(root, "data", "skills", "yoop")), false);

	// Self-contained skill files exist
	assert.equal(fs.existsSync(skillMd), true);
	assert.equal(fs.existsSync(overviewMd), true);

	const raw = fs.readFileSync(skillMd, "utf8");
	const fm = parseSkillFrontmatter(raw);
	assert.equal(fm.name, "yoop");
	assert.ok(fm.description.length > 0 && fm.description.length <= 1024);

	// Concise & focused on calling/delegating (no deep internals dump)
	const lineCount = raw.split(/\r?\n/).length;
	assert.ok(lineCount <= 220, `SKILL.md should stay concise (<= 220 lines), got ${lineCount}`);
	assert.ok(raw.includes("references/overview.md"));
	assert.ok(raw.includes("yoop --project"));
	assert.ok(raw.includes("子代理"));
	assert.ok(raw.includes("Ctrl+Q"));
	assert.ok(!raw.includes("check-arch.mjs"));
	assert.ok(!raw.includes("exactOptionalPropertyTypes"));

	// Separate overview doc exists and gives light explanation
	const overview = fs.readFileSync(overviewMd, "utf8");
	assert.ok(overview.includes("~/.yoop"));
	assert.ok(overview.includes("~/.pi/agent"));
});

test("buildExternalAgentPrompt instructs external agent how to install and use the yoop skill", () => {
	const root = getYoopPackageRoot();
	const skillDir = getExternalYoopSkillDir(root);
	const text = buildExternalAgentPrompt({ packageRoot: root });

	assert.equal(/\x1b\[/.test(text), false);
	assert.ok(text.includes(skillDir));
	assert.ok(text.includes("SKILL.md"));
	assert.ok(/安装|复制/.test(text));
	assert.ok(text.includes("~/.agents/skills/yoop") || text.includes(".claude/skills/yoop"));
	assert.ok(text.includes("references/overview.md"));
	// Explicitly warns not to put it inside Yoop's own skills dir
	assert.ok(text.includes("~/.yoop/skills"));
});

test("slash command /agent-prompt opens preview with install & use prompt for external yoop skill", async () => {
	assert.ok(SLASH_COMMANDS.includes("agent-prompt"));

	let previewTitle = "";
	let previewBody = "";
	const fakeCtx = {
		t: (k) => (k === "cmd_agent-prompt" ? "安装与使用 yoop skill" : k),
		overlays: {
			async showPreview(title, content) {
				previewTitle = title;
				previewBody = content;
			},
		},
		appendNotice() {},
	};

	await dispatchSlashCommand("/agent-prompt", fakeCtx, {
		onQuit() {},
		async onRestartProject() {},
		async onRetry() {},
		async onCompact() {},
		onAfterBranch() {},
		async onSendPrompt() {},
	});

	assert.ok(previewTitle.length > 0);
	assert.ok(previewBody.includes("external-skill"));
	assert.ok(previewBody.includes("SKILL.md"));
});
