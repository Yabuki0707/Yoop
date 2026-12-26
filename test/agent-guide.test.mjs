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

test("external-skill/yoop follows Claude Skill spec without references/overview.md or data/skills leak", () => {
	const root = getYoopPackageRoot();
	const skillDir = getExternalYoopSkillDir(root);
	const skillMd = path.join(skillDir, "SKILL.md");

	assert.equal(fs.existsSync(path.join(root, "data", "skills", "yoop")), false);
	assert.equal(fs.existsSync(path.join(skillDir, "references", "overview.md")), false);
	assert.equal(fs.existsSync(skillMd), true);

	const raw = fs.readFileSync(skillMd, "utf8");
	const fm = parseSkillFrontmatter(raw);
	assert.equal(fm.name, "yoop");
	assert.ok(fm.description.length > 0 && fm.description.length <= 1024);
	assert.ok(raw.includes("yoop --project"));
	assert.ok(raw.includes("Ctrl+Q"));
	assert.ok(raw.includes("子代理"));
});

test("buildExternalAgentPrompt is concise and points directly to external-skill/yoop", () => {
	const root = getYoopPackageRoot();
	const skillDir = getExternalYoopSkillDir(root);
	const text = buildExternalAgentPrompt({ packageRoot: root });

	assert.equal(/\x1b\[/.test(text), false);
	assert.ok(text.includes(skillDir));
	assert.ok(text.includes("SKILL.md"));
	assert.ok(!text.includes("overview.md"));
	assert.ok(text.split(/\r?\n/).length <= 10);
});

test("slash command /agent-prompt opens preview with concise install prompt", async () => {
	assert.ok(SLASH_COMMANDS.includes("agent-prompt"));

	let previewTitle = "";
	let previewBody = "";
	const fakeCtx = {
		t: (k) => (k === "cmd_agent-prompt" ? "安装并使用 yoop skill" : k),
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
