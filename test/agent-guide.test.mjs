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
const { copyTextToClipboard } = await import("../dist/ui/clipboard.js");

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
	assert.ok(raw.includes("-p"));
	assert.ok(raw.includes("Ctrl+Q"));
	assert.ok(raw.includes("子代理"));
	assert.ok(raw.split(/\r?\n/).length <= 50, "external-skill/yoop SKILL.md should stay lean");
	assert.equal(fs.existsSync(path.join(skillDir, "references", "project-config.md")), true);
	assert.equal(fs.existsSync(path.join(skillDir, "references", "interactive-commands.md")), true);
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

test("slash command /agent-prompt outputs via handler without opening a modal overlay", async () => {
	assert.ok(SLASH_COMMANDS.includes("agent-prompt"));

	let previewCalled = false;
	let delivered = "";
	const fakeCtx = {
		t: (k) => (k === "cmd_agent-prompt" ? "安装并使用 yoop skill" : k),
		overlays: {
			async showPreview() {
				previewCalled = true;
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
		onAgentPrompt(text) {
			delivered = text;
		},
	});

	assert.equal(previewCalled, false, "/agent-prompt must NOT open an uncopyable modal overlay");
	assert.ok(delivered.includes("external-skill"));
	assert.ok(delivered.includes("SKILL.md"));
});

test("copyTextToClipboard writes UTF-8 text per platform and fails gracefully", () => {
	const calls = [];
	const okSpawn = (cmd, args, opts) => {
		calls.push({ cmd, args, input: opts?.input });
		return { status: 0 };
	};
	assert.equal(copyTextToClipboard("测试中文提示词", { platform: "win32", spawnImpl: okSpawn }), true);
	assert.equal(calls[0].cmd, "powershell.exe");
	assert.equal(calls[0].input, "测试中文提示词");

	calls.length = 0;
	assert.equal(copyTextToClipboard("hello", { platform: "darwin", spawnImpl: okSpawn }), true);
	assert.equal(calls[0].cmd, "pbcopy");

	const failSpawn = () => ({ status: 1 });
	assert.equal(copyTextToClipboard("hello", { platform: "linux", spawnImpl: failSpawn }), false);
});
