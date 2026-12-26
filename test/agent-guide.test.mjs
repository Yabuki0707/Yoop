import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const {
	buildExternalAgentPrompt,
	getDocIndexEntries,
	getYoopPackageRoot,
} = await import("../dist/core/agent-guide.js");
const { SLASH_COMMANDS, dispatchSlashCommand } = await import("../dist/ui/commands.js");

test("getYoopPackageRoot resolves docs index entries that all exist on disk", () => {
	const root = getYoopPackageRoot();
	const docs = getDocIndexEntries(root);
	assert.ok(docs.length >= 4);
	for (const doc of docs) {
		assert.equal(fs.existsSync(doc.filePath), true, `Missing doc file: ${doc.filePath}`);
		assert.ok(doc.purpose.length > 0);
	}
});

test("buildExternalAgentPrompt outputs clean copy-ready prompt with exact paths, rules, and doc index", () => {
	const root = getYoopPackageRoot();
	const text = buildExternalAgentPrompt({ packageRoot: root, yoopHome: "C:\\Users\\Test\\.yoop" });

	// Plain text, no ANSI escape codes
	assert.equal(/\x1b\[/.test(text), false);
	assert.ok(text.includes("Yoop"));
	assert.ok(text.includes("YarnLoop"));
	assert.ok(text.includes(root));
	assert.ok(text.includes("C:\\Users\\Test\\.yoop"));
	assert.ok(text.includes("yoop --project"));
	assert.ok(text.includes("Ctrl+Q"));
	assert.ok(text.includes("Ctrl+C"));
	assert.ok(text.includes("~/.pi/agent"));
	assert.ok(text.includes("npm run verify"));

	for (const doc of getDocIndexEntries(root)) {
		assert.ok(text.includes(doc.filePath), `Prompt missing doc path: ${doc.filePath}`);
	}
});

test("slash command /agent-prompt is registered and opens preview with external agent prompt and docs index", async () => {
	assert.ok(SLASH_COMMANDS.includes("agent-prompt"));

	let previewTitle = "";
	let previewBody = "";
	const fakeCtx = {
		t: (k) => (k === "cmd_agent-prompt" ? "外部 Agent 提示词" : k),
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
	assert.ok(previewBody.includes("YarnLoop"));
	assert.ok(previewBody.includes("yoop --project"));
	assert.ok(previewBody.includes("docs"));
	assert.ok(previewBody.includes("npm run verify"));
});
