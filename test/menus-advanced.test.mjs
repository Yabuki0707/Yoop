import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const TMP_HOME = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-menu2-home-"));
process.env.YOOP_HOME = TMP_HOME;

const { t } = await import("../dist/core/i18n.js");
const { initYoopProject, loadProject } = await import("../dist/core/project.js");
const { isProjectHooksTrusted } = await import("../dist/core/project-trust.js");
const hooksStore = await import("../dist/core/hooks-store.js");
const { loadConfiguredProviders } = await import("../dist/core/providers.js");
const { runResumeMenu, runBranchMenu, runBtwAction } = await import("../dist/ui/menus/session-menu.js");
const { runHooksMenu } = await import("../dist/ui/menus/hooks-menu.js");
const { editHooksJsonFile, openHookDetail, pickHookEvent } = await import("../dist/ui/menus/hook-detail-menu.js");
const { openModuleDetail, toggleModuleId } = await import("../dist/ui/menus/module-detail-menu.js");
const { runProviderMenu } = await import("../dist/ui/menus/provider-menu.js");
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
	const calls = { selectMenu: [], promptTextInput: [], confirmDialog: [], previews: [], editPrompt: [], pickLanguage: [], inline: [] };
	return {
		calls,
		queues,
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
	const state = { mainPromptId: "anti-fish-bagu", moduleIds: [], moduleOptions: {}, defaultCotLanguage: "zh-CN" };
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

test("session menus handle resume selection, branch navigation and btw failure notices", async () => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-sessmenu-"));
	try {
		initYoopProject(root, { name: "会话书" });
		const project = loadProject(root);
		const sessionDir = path.join(TMP_HOME, "sessions-menu");
		fs.mkdirSync(sessionDir, { recursive: true });
		const { ctx, notices } = makeCtx(project);
		await runResumeMenu(ctx, async () => {});
		assert.equal(notices.at(-1)[0], "err");

		const opened = [];
		const agentHandle = { sessionId: "s-menu", sessionDir, session: { sessionFile: undefined } };
		ctx.getAgentHandle = () => agentHandle;
		ctx.overlays = scriptedOverlays({ menus: ["__new__"] });
		await runResumeMenu(ctx, async (file) => opened.push(file));
		assert.deepEqual(opened, [undefined]);
		assert.equal(ctx.overlays.calls.selectMenu[0].items[0].value, "__new__");

		const branchCalls = [];
		const after = [];
		const fakeSession = {
			getUserMessagesForForking: () => [{ entryId: "e1", text: "第一轮" }, { entryId: "e2", text: "第二轮" }],
			navigateTree: async (id, opts) => {
				branchCalls.push({ id, opts });
				return { editorText: "回退正文" };
			},
		};
		ctx.getAgentHandle = () => ({ ...agentHandle, session: fakeSession });
		ctx.overlays = scriptedOverlays({ menus: ["e1", "plain"] });
		await runBranchMenu(ctx, (text) => after.push(text), async () => {});
		assert.deepEqual(branchCalls, [{ id: "e1", opts: { summarize: false } }]);
		assert.deepEqual(after, ["回退正文"]);
		assert.equal(notices.at(-1)[0], "ok");
		assert.equal(ctx.overlays.calls.selectMenu[0].items[0].value, "e2");

		ctx.overlays = scriptedOverlays();
		await runBtwAction(ctx, "续写");
		assert.equal(notices.at(-1)[0], "err");
		assert.match(notices.at(-1)[1], /缺少 SessionManager/);
	} finally {
		fs.rmSync(root, { recursive: true, force: true });
	}
});

test("hooks menu creates, toggles, deletes hooks and hook-detail edits raw JSON", async () => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-hookmenu-"));
	try {
		initYoopProject(root, { name: "钩子书" });
		const project = loadProject(root);
		const { ctx, notices } = makeCtx(project);

		ctx.overlays = scriptedOverlays({ menus: ["post_write", null] });
		assert.equal(await pickHookEvent(ctx, "post_turn"), "post_write");
		assert.equal(await pickHookEvent(ctx, "post_turn"), null);

		ctx.overlays = scriptedOverlays();
		ctx.overlays.editPromptFileInteractive = async (_title, _filePath, _cur, onSave) => {
			assert.equal(await onSave("{bad"), false);
			assert.equal(await onSave(JSON.stringify({ hooks: [{ event: "turn_end", command: "echo raw" }] })), true);
		};
		await editHooksJsonFile(ctx, "global");
		assert.equal(notices.at(-1)[0], "err");
		assert.ok(fs.readFileSync(path.join(TMP_HOME, "hooks.json"), "utf8").includes("echo raw"));

		ctx.overlays = scriptedOverlays({
			menus: ["__add_custom__", "project", "post_write", null],
			prompts: ["我的钩子", "*.md"],
			inline: ["echo hook-ok"],
		});
		await runHooksMenu(ctx);
		const created = hooksStore.listHooksByScope("project", root);
		assert.equal(created.length, 1);
		assert.equal(created[0].rule.name, "我的钩子");
		assert.equal(created[0].rule.event, "post_write");
		assert.equal(created[0].rule.matcher, "*.md");
		assert.equal(created[0].rule.command, "echo hook-ok");
		assert.equal(notices.at(-1)[0], "ok");

		ctx.overlays = scriptedOverlays({ menus: ["hook:project:0", "toggle", null, null] });
		await runHooksMenu(ctx);
		assert.equal(hooksStore.listHooksByScope("project", root)[0].rule.enabled, false);

		ctx.overlays = scriptedOverlays({ menus: ["delete"], confirms: [true] });
		await openHookDetail(ctx, "project", 0);
		assert.equal(hooksStore.listHooksByScope("project", root).length, 0);
		assert.equal(notices.at(-1)[0], "ok");

		ctx.overlays = scriptedOverlays({ menus: ["__trust_project__", null] });
		await runHooksMenu(ctx);
		assert.equal(isProjectHooksTrusted(root), true);
	} finally {
		fs.rmSync(root, { recursive: true, force: true });
	}
});

test("module detail toggles modules and persists ban-word action settings", async () => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-modmenu-"));
	try {
		initYoopProject(root, { name: "模块书" });
		const project = loadProject(root);
		project.config.modules = ["hard-ban-words"];
		const { ctx, notices } = makeCtx(project);
		ctx.getEffectivePromptState = () => ({ moduleIds: project.config.modules ?? [], moduleOptions: project.config.moduleOptions ?? {}, defaultCotLanguage: "zh-CN" });

		toggleModuleId(ctx, "hard-ban-words");
		assert.deepEqual(project.config.modules, []);
		assert.deepEqual(loadProject(root).config.modules, []);
		toggleModuleId(ctx, "hard-ban-words");
		assert.deepEqual(loadProject(root).config.modules, ["hard-ban-words"]);

		ctx.overlays = scriptedOverlays({ menus: ["ban_action", "reject", null] });
		await openModuleDetail(ctx, "hard-ban-words");
		assert.equal(project.config.moduleOptions["hard-ban-words"].onWriteAction, "reject");
		assert.equal(loadProject(root).config.moduleOptions["hard-ban-words"].onWriteAction, "reject");
		assert.ok(ctx.overlays.calls.selectMenu.length >= 3);
		assert.equal(notices.length, 0);
	} finally {
		fs.rmSync(root, { recursive: true, force: true });
	}
});

test("provider menu adds a configured provider and edits its enabled state", async () => {
	initYoopProject(path.join(TMP_HOME, "provider-book"), { name: "厂商书" });
	const { ctx, notices } = makeCtx(null);
	ctx.overlays = scriptedOverlays({
		menus: ["grp:deepseek", "deepseek-anthropic", "cfg:deepseek-anthropic", "toggle", null],
		prompts: ["https://api.deepseek.com/anthropic", "sk-test", "deepseek-flash, deepseek-v4-pro"],
	});
	await runProviderMenu(ctx);
	const configured = loadConfiguredProviders();
	assert.equal(configured.length, 1);
	const entry = configured[0];
	assert.equal(entry.id, "deepseek-anthropic");
	assert.equal(entry.baseUrl, "https://api.deepseek.com/anthropic");
	assert.equal(entry.apiKey, "sk-test");
	assert.deepEqual(entry.models.map((m) => m.id), ["deepseek-flash", "deepseek-v4-pro"]);
	assert.equal(entry.enabled, false);
	assert.ok(notices.some(([level, msg]) => level === "ok" && msg.includes("DeepSeek")));
});

test.after(() => {
	fs.rmSync(TMP_HOME, { recursive: true, force: true });
});
