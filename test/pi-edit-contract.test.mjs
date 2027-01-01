import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const TMP_HOME = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-b22-home-"));
process.env.YOOP_HOME = TMP_HOME;

const { loadPi } = await import("../dist/agent/pi-bridge.js");
const { FileFingerprintStore } = await import("../dist/core/fingerprint.js");
const { evaluateToolCallGuard } = await import("../dist/agent/tool-guard.js");

test("Pi edit prepareArguments normalizes legacy/single/string edits and tool-guard reads the normalized edits[]", async () => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-b22-proj-"));
	try {
		const file = path.join(root, "scene.md");
		fs.writeFileSync(file, "第一行\n旧的第二行\n第三行\n", "utf8");
		const pi = await loadPi();
		const editDef = pi.createEditToolDefinition(root);
		assert.equal(typeof editDef.prepareArguments, "function");

		const legacy = editDef.prepareArguments({ path: "scene.md", oldText: "旧的第二行", newText: "这里是禁用词甲。" });
		assert.deepEqual(legacy, { path: "scene.md", edits: [{ oldText: "旧的第二行", newText: "这里是禁用词甲。" }] });
		const singleObject = editDef.prepareArguments({ path: "scene.md", edits: { oldText: "旧的第二行", newText: "新" } });
		assert.equal(Array.isArray(singleObject.edits), true);
		assert.equal(singleObject.edits.length, 1);
		const stringified = editDef.prepareArguments({ path: "scene.md", edits: JSON.stringify([{ oldText: "旧的第二行", newText: "新" }]) });
		assert.equal(Array.isArray(stringified.edits), true);

		const ctx = {
			projectRoot: root,
			buildSystemPrompt: () => "sys",
			getPermissionState: () => ({ tier: "auto" }),
			getPromptState: () => ({
				mainPromptId: "concise-free",
				moduleIds: ["hard-ban-words"],
				moduleOptions: {
					"hard-ban-words": { injectInPrompt: true, onWriteAction: "reject", customWords: ["禁用词甲"] },
				},
				defaultCotLanguage: "zh-CN",
				themeText: "",
			}),
			fingerprintStore: new FileFingerprintStore(),
			onConfirmWrite: async () => true,
		};
		ctx.fingerprintStore.recordFromDisk(file);
		const blocked = await evaluateToolCallGuard({ toolName: "edit", input: legacy }, ctx);
		assert.equal(blocked?.block, true);
		assert.match(blocked.reason, /禁用词甲/);
	} finally {
		fs.rmSync(root, { recursive: true, force: true });
	}
});

test.after(() => {
	fs.rmSync(TMP_HOME, { recursive: true, force: true });
});
