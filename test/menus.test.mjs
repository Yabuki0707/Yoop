import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const TMP_HOME = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-menu-home-"));
process.env.YOOP_HOME = TMP_HOME;

const { t } = await import("../dist/core/i18n.js");
const { loadGlobalSettings } = await import("../dist/core/paths.js");
const { initYoopProject, isYoopProject, loadProject } = await import("../dist/core/project.js");
const { CheckpointStore } = await import("../dist/core/checkpoints.js");
const { FileFingerprintStore } = await import("../dist/core/fingerprint.js");
const { listSkills } = await import("../dist/core/skills.js");
const { pickOrCreateProject } = await import("../dist/ui/menus/project-menu.js");
const { runSettingMenu } = await import("../dist/ui/menus/setting-menu.js");
const { runAgentsMenu } = await import("../dist/ui/menus/agents-menu.js");
const { runUndoMenu } = await import("../dist/ui/menus/undo-menu.js");
const { buildSkillInvocationPrompt, runSkillMenu } = await import("../dist/ui/menus/skill-menu.js");
const zhT = (key, vars) => t("zh-CN", key, vars);

class FakeText {
	constructor(text) {
		this.text = String(text);
	}
	invalidate() {}
	render() {
		return this.text.split("\n");
	}
}

function baseSettings() {
	return {
		uiLanguage: "zh-CN",
		defaultCotLanguage: "zh-CN",
		defaultMainPrompt: "anti-fish-bagu",
		defaultModules: [],
		defaultPermission: "ask",
		defaultThinkingLevel: "medium",
		thinkingDisplay: "collapsed",
		autoCleanThinking: false,
		identityArmorBreak: false,
		externalEditor: "",
		disabledSkills: [],
	};
}

function scriptedOverlays(script = {}) {
	const queues = {
		menus: [...(script.menus ?? [])],
		prompts: [...(script.prompts ?? [])],
		confirms: [...(script.confirms ?? [])],
		inline: [...(script.inline ?? [])],
		languages: [...(script.languages ?? [])],
	};
	const calls = { selectMenu: [], promptTextInput: [], confirmDialog: [], previews: [], editPrompt: [], pickLanguage: [] };
	return {
		calls,
		async selectMenu(title, items, opts) {
			calls.selectMenu.push({ title, items, opts });
			return queues.menus.shift() ?? null;
		},
		async promptTextInput(title, opts) {
			calls.promptTextInput.push({ title, opts });
			return queues.prompts.shift() ?? null;
		},
		async confirmDialog(title, detail) {
			calls.confirmDialog.push({ title, detail });
			return queues.confirms.shift() ?? false;
		},
		async showPreview(title, content) {
			calls.previews.push({ title, content });
		},
		async editPromptFileInteractive(title, filePath, current, onSave) {
			calls.editPrompt.push({ title, filePath, current, onSave });
		},
		async editTextInlineModal(title, subtitle, initial) {
			calls.inline.push({ title, subtitle, initial });
			return queues.inline.shift() ?? null;
		},
		async pickLanguage(title, current) {
			calls.pickLanguage.push({ title, current });
			return queues.languages.shift() ?? null;
		},
	};
}

function makeCtx(project, overrides = {}) {
	const notices = [];
	const state = { mainPromptId: "concise-fire", moduleIds: [], moduleOptions: {}, defaultCotLanguage: "zh-CN" };
	const ctx = {
		tuiLib: { Text: FakeText, Key: { space: " " }, matchesKey: (data, key) => data === key },
		overlays: scriptedOverlays(),
		globalSettings: baseSettings(),
		subagentManager: { getSnapshot: () => [], hasRunning: () => false, clearFinished() {}, abortAll() {} },
		getProject: () => project,
		setProject: (next) => {
			project = next;
		},
		getAgentHandle: () => null,
		getModelRuntime: () => null,
		getAvailableModels: () => [],
		setAvailableModels() {},
		getLang: () => "zh-CN",
		t: zhT,
		permLabel: (tier) => tier,
		getEffectivePromptState: () => state,
		getEffectivePermissionState: () => ({ tier: "ask" }),
		appendNotice: (msg, level = "info") => notices.push([level, msg]),
		updateStatusBar() {},
		refreshAutocomplete() {},
		renderHeader() {},
		...overrides,
	};
	return { ctx, notices, state };
}

test("project menu mandatory picker and custom-directory creation bind the selected project", async () => {
	const parent = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-pm-"));
	try {
		const { ctx, notices } = makeCtx(null);
		ctx.overlays = scriptedOverlays({ menus: ["__create_custom__", "input"], prompts: [parent, "新书"] });
		const ok = await pickOrCreateProject(ctx, { mandatory: true });
		assert.equal(ok, true);
		assert.equal(ctx.overlays.calls.selectMenu[0].title, zhT("selectProject"));
		assert.equal(ctx.overlays.calls.selectMenu[0].opts.footerHint, zhT("hintSelectQuit"));
		const target = path.join(parent, "新书");
		assert.equal(isYoopProject(target), true);
		assert.equal(ctx.getProject().root, path.resolve(target));
		assert.equal(loadProject(target).config.name, "新书");

		ctx.overlays = scriptedOverlays({ menus: [null] });
		assert.equal(await pickOrCreateProject(ctx, { mandatory: false }), false);
		assert.equal(ctx.overlays.calls.selectMenu[0].title, zhT("switchProject"));
		assert.equal(notices.length, 0);
	} finally {
		fs.rmSync(parent, { recursive: true, force: true });
	}
});

test("setting menu persists permission, thinking display and auto-clean toggles", async () => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-sm-"));
	try {
		initYoopProject(root, { name: "设置书" });
		const project = loadProject(root);
		const applied = [];
		const { ctx, notices } = makeCtx(project, { applyThinkingDisplay: (mode) => applied.push(mode) });
		ctx.overlays = scriptedOverlays({
			menus: ["default_perm", "readonly", "thinking_display", "expanded", "auto_clean_thinking", null],
		});
		await runSettingMenu(ctx);
		assert.equal(ctx.globalSettings.defaultPermission, "readonly");
		assert.equal(ctx.globalSettings.thinkingDisplay, "expanded");
		assert.equal(ctx.globalSettings.autoCleanThinking, true);
		assert.deepEqual(applied, ["expanded"]);
		const persisted = loadGlobalSettings();
		assert.equal(persisted.defaultPermission, "readonly");
		assert.equal(persisted.thinkingDisplay, "expanded");
		assert.equal(persisted.autoCleanThinking, true);
		assert.ok(notices.some(([level]) => level === "ok"));
	} finally {
		fs.rmSync(root, { recursive: true, force: true });
	}
});

test("agents menu previews records, clears finished runs and aborts running runs", async () => {
	const records = [
		{
			id: "s1",
			role: "试写A",
			task: "写开头",
			readOnly: true,
			modelId: "m1",
			status: "done",
			startedAt: 0,
			endedAt: 1000,
			currentTool: "",
			preview: "预览",
			chars: 20,
			output: "试写结果",
			error: "",
		},
	];
	let cleared = 0;
	let aborted = 0;
	const manager = {
		getSnapshot: () => records,
		hasRunning: () => records.some((r) => r.status === "running"),
		clearFinished: () => {
			cleared++;
		},
		abortAll: () => {
			aborted++;
		},
	};
	const { ctx, notices } = makeCtx(null, { subagentManager: manager });
	ctx.overlays = scriptedOverlays({ menus: ["s1"] });
	await runAgentsMenu(ctx);
	assert.equal(ctx.overlays.calls.previews.length, 1);
	assert.equal(ctx.overlays.calls.previews[0].title, "试写A");
	assert.ok(ctx.overlays.calls.previews[0].content.includes("试写结果"));
	assert.ok(ctx.overlays.calls.previews[0].content.includes(zhT("readOnly")));

	ctx.overlays = scriptedOverlays({ menus: ["__clear__"] });
	await runAgentsMenu(ctx);
	assert.equal(cleared, 1);
	ctx.overlays = scriptedOverlays({ menus: ["__abort__"] });
	await runAgentsMenu(ctx);
	assert.equal(aborted, 1);

	records.length = 0;
	ctx.overlays = scriptedOverlays();
	await runAgentsMenu(ctx);
	assert.equal(notices.at(-1)[1], zhT("noAgents"));
});

test("undo menu force-confirms stale checkpoints, restores bytes and records fingerprints", async () => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-um-"));
	try {
		const file = path.join(root, "ch1.md");
		fs.writeFileSync(file, "原始正文", "utf8");
		const store = new CheckpointStore(root);
		store.capture(file, "write");
		fs.writeFileSync(file, "外部改后", "utf8");
		const { ctx, notices } = makeCtx(null, {
			getAgentHandle: () => ({ checkpointStore: store, fingerprintStore: new FileFingerprintStore() }),
		});
		ctx.overlays = scriptedOverlays({ menus: ["__latest__"], confirms: [true] });
		await runUndoMenu(ctx);
		assert.equal(fs.readFileSync(file, "utf8"), "原始正文");
		assert.equal(ctx.overlays.calls.confirmDialog.length, 1);
		assert.equal(notices.at(-1)[0], "ok");

		const emptyRoot = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-um-empty-"));
		const empty = new CheckpointStore(emptyRoot);
		ctx.overlays = scriptedOverlays();
		ctx.getAgentHandle = () => ({ checkpointStore: empty, fingerprintStore: new FileFingerprintStore() });
		await runUndoMenu(ctx);
		assert.equal(notices.at(-1)[1], zhT("undoNoSnapshots"));
		fs.rmSync(emptyRoot, { recursive: true, force: true });

		ctx.getAgentHandle = () => null;
		await runUndoMenu(ctx);
		assert.equal(notices.at(-1)[1], zhT("modelNotReady"));
	} finally {
		fs.rmSync(root, { recursive: true, force: true });
	}
});

test("skill menu builds invocation prompts and toggles/invokes project skills", async () => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-sk-"));
	try {
		const skillDir = path.join(root, ".yoop", "skills", "sample-skill");
		fs.mkdirSync(skillDir, { recursive: true });
		const skillFile = path.join(skillDir, "SKILL.md");
		fs.writeFileSync(skillFile, "---\nname: sample-skill\ndescription: 测试技能\n---\n技能正文\n", "utf8");
		initYoopProject(root, { name: "技能书" });
		const project = loadProject(root);
		const skill = listSkills(root).find((item) => item.name === "sample-skill");
		assert.ok(skill);
		assert.ok(buildSkillInvocationPrompt(skill, "  加悬疑  ", zhT).includes("加悬疑"));
		assert.equal(buildSkillInvocationPrompt(skill, "", zhT).includes(zhT("skillInvokeUserTask", { task: "" })), false);

		const { ctx, notices } = makeCtx(project);
		ctx.overlays = scriptedOverlays({ menus: ["sample-skill", "toggle", null, null] });
		await runSkillMenu(ctx, async () => {});
		assert.ok(ctx.globalSettings.disabledSkills.includes("sample-skill"));
		assert.equal(notices.at(-1)[0], "ok");

		const invoked = [];
		ctx.overlays = scriptedOverlays({ menus: ["sample-skill", "invoke"], prompts: ["改写成悬疑"] });
		await runSkillMenu(ctx, async (prompt) => invoked.push(prompt));
		assert.equal(invoked.length, 1);
		assert.ok(invoked[0].includes("sample-skill"));
		assert.ok(invoked[0].includes("改写成悬疑"));
	} finally {
		fs.rmSync(root, { recursive: true, force: true });
	}
});

test.after(() => {
	fs.rmSync(TMP_HOME, { recursive: true, force: true });
});
