import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const TMP_HOME = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-core-home-"));
process.env.YOOP_HOME = TMP_HOME;

const { createAskSuiteToolDefinitions } = await import("../dist/agent/ask-tools.js");
const { createSubagentToolDefinition } = await import("../dist/agent/subagent-tool.js");
const { getProjectFileEntries, invalidateProjectFileIndex } = await import("../dist/core/file-index.js");
const { FileFingerprintStore } = await import("../dist/core/fingerprint.js");
const { HOOK_EVENT_METAS, normalizeRule, serializeRule } = await import("../dist/core/hooks-types.js");
const hooksStore = await import("../dist/core/hooks-store.js");
const { getModelSizeHint } = await import("../dist/core/model-hints.js");
const { isPathInside, resolveToolPath } = await import("../dist/core/path-safety.js");
const promptFiles = await import("../dist/core/prompt-files.js");
const { DEFAULT_TASTE_TEMPLATE, ensureDefaultPromptFiles } = await import("../dist/core/prompt-seeding.js");
const { getYoopPaths } = await import("../dist/core/paths.js");
const { initYoopProject, loadProject } = await import("../dist/core/project.js");
const { isProjectHooksTrusted } = await import("../dist/core/project-trust.js");
const { t } = await import("../dist/core/i18n.js");
const { PromptStateCache } = await import("../dist/ui/prompt-state-cache.js");
const { emitSessionLifecycleHook, ensureProjectHooksTrusted } = await import("../dist/ui/session-hooks.js");
const zhT = (key, vars) => t("zh-CN", key, vars);

test("ask suite tools expose six schemas, no-UI envelopes, validation errors and handler answers", async () => {
	const noUi = await createAskSuiteToolDefinitions(null);
	assert.deepEqual(noUi.map((tool) => tool.name).sort(), ["ask_form", "ask_pick", "ask_picks", "ask_poll", "ask_table", "ask_tree"]);
	const noUiPick = await noUi.find((tool) => tool.name === "ask_pick").execute("tc-0", {
		question: "题材？",
		options: [{ label: "悬疑" }, { label: "言情" }],
	});
	assert.equal(noUiPick.details.error, "no_ui");
	assert.equal(noUiPick.details.cancelled, true);

	const handler = {
		runPick: async () => ({ kind: "option", answer: "悬疑", note: "要紧张感" }),
		runPicks: async () => ({ kind: "option", answer: "悬疑、言情", selected: ["悬疑", "言情"] }),
		runForm: async () => ({ answers: [{ kind: "option", answer: "悬疑" }], cancelled: false }),
		runTree: async () => ({ steps: [{ nodeId: "root", question: "题材？", label: "悬疑" }], ended: "completed" }),
		runTable: async () => ({ rows: [{ row: "第1章", verdict: "approve" }], cancelled: false }),
	};
	const tools = await createAskSuiteToolDefinitions(handler);
	const byName = Object.fromEntries(tools.map((tool) => [tool.name, tool]));
	const picked = await byName.ask_pick.execute("tc-1", { question: "题材？", options: [{ label: "悬疑", recommended: true }, { label: "言情" }] });
	assert.match(picked.content[0].text, /悬疑/);
	assert.match(picked.content[0].text, /recommended/);
	const invalid = await byName.ask_pick.execute("tc-2", { question: "题材？", options: [{ label: "其他" }, { label: "言情" }] });
	assert.equal(invalid.details.error, "reserved_label");
	assert.match(invalid.content[0].text, /reserved_label/);
	const picks = await byName.ask_picks.execute("tc-3", { question: "元素？", options: [{ label: "悬疑" }, { label: "言情" }] });
	assert.match(picks.content[0].text, /悬疑/);
	const form = await byName.ask_form.execute("tc-4", { questions: [{ question: "题材？", options: [{ label: "悬疑" }, { label: "言情" }] }] });
	assert.match(form.content[0].text, /悬疑/);
	const tree = await byName.ask_tree.execute("tc-5", {
		root: "root",
		nodes: [{ id: "root", question: "题材？", options: [{ label: "悬疑" }, { label: "言情" }] }],
	});
	assert.match(tree.content[0].text, /悬疑/);
	const table = await byName.ask_table.execute("tc-6", { rows: [{ label: "第1章" }, { label: "第2章" }] });
	assert.match(table.content[0].text, /第1章/);
	handler.runForm = async () => null;
	const declined = await byName.ask_form.execute("tc-7", { questions: [{ question: "题材？", options: [{ label: "悬疑" }, { label: "言情" }] }] });
	assert.equal(declined.details.cancelled, true);
});

test("subagent tool validates project files, defaults readOnly, forwards model warnings and errors", async () => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-subtool-"));
	try {
		const project = initYoopProject(root, { name: "book" });
		const calls = [];
		let nextRecord = { id: "sub-1", role: "考据", status: "done", startedAt: 0, endedAt: 1000, output: "查证结果", modelId: "m1" };
		const manager = {
			async runSubagent(opts) {
				calls.push(opts);
				return { ...nextRecord, role: opts.role, modelId: opts.model?.id ?? "unknown" };
			},
		};
		const tool = await createSubagentToolDefinition({
			subagentManager: manager,
			project: loadProject(root) ?? project,
			getPromptState: () => ({ mainPromptId: "concise-free", moduleIds: [], moduleOptions: {}, defaultCotLanguage: "zh-CN", themeText: "" }),
			getPermissionState: () => ({ tier: "ask" }),
			onConfirmWrite: async () => true,
			modelRuntime: {},
			getModel: () => ({ provider: "p", id: "m1" }),
			resolveModel: (requested) => (requested ? { model: { provider: "p", id: "m2" }, warning: "已回退" } : { model: { provider: "p", id: "m1" } }),
			getThinkingLevel: () => "off",
			fingerprintStore: new FileFingerprintStore(),
		});
		const ok = await tool.execute("tc-1", { role: "考据", task: "查资料", files: ["设定.md"] });
		assert.equal(ok.isError, undefined);
		assert.match(ok.content[0].text, /\[子代理完成 · 考据/);
		assert.match(ok.content[0].text, /查证结果/);
		assert.equal(calls[0].readOnly, true);
		assert.ok(calls[0].task.includes("设定.md"));

		const blocked = await tool.execute("tc-2", { role: "考据", task: "越界", files: ["../outside.md"] });
		assert.equal(blocked.isError, true);
		assert.match(blocked.content[0].text, /越界/);
		assert.equal(calls.length, 1);

		const writable = await tool.execute("tc-3", { role: "润色", task: "改稿", readOnly: false, model: "m2" });
		assert.equal(calls[1].readOnly, false);
		assert.equal(calls[1].model.id, "m2");
		assert.match(writable.content[0].text, /已回退/);

		nextRecord = { id: "sub-2", role: "考据", status: "error", startedAt: 0, endedAt: 1000, error: "模型失败", output: "", modelId: "m1" };
		const failed = await tool.execute("tc-4", { role: "考据", task: "查资料" });
		assert.equal(failed.isError, true);
		assert.match(failed.content[0].text, /执行失败：模型失败/);
		nextRecord = { id: "sub-3", role: "考据", status: "aborted", startedAt: 0, endedAt: 1000, output: "", modelId: "m1" };
		const aborted = await tool.execute("tc-5", { role: "考据", task: "查资料" });
		assert.equal(aborted.isError, true);
		assert.match(aborted.content[0].text, /已被中断/);
	} finally {
		fs.rmSync(root, { recursive: true, force: true });
	}
});

test("file index caches scans, skips ignored dirs, and invalidates on demand", () => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-index-"));
	try {
		fs.mkdirSync(path.join(root, "sub"), { recursive: true });
		fs.mkdirSync(path.join(root, "node_modules"), { recursive: true });
		fs.mkdirSync(path.join(root, ".yoop", "sessions"), { recursive: true });
		fs.writeFileSync(path.join(root, "a.md"), "a", "utf8");
		fs.writeFileSync(path.join(root, "sub", "b.md"), "b", "utf8");
		fs.writeFileSync(path.join(root, "node_modules", "skip.md"), "x", "utf8");
		fs.writeFileSync(path.join(root, ".yoop", "config.json"), "{}", "utf8");
		fs.writeFileSync(path.join(root, ".yoop", "sessions", "s.jsonl"), "{}", "utf8");
		const entries = getProjectFileEntries(root);
		const rels = entries.map((entry) => entry.relPath);
		assert.ok(rels.includes("a.md"));
		assert.ok(rels.includes("sub/b.md"));
		assert.ok(rels.includes(".yoop/config.json"));
		assert.equal(rels.some((rel) => rel.startsWith("node_modules")), false);
		assert.equal(rels.some((rel) => rel.startsWith(".yoop/sessions")), false);

		fs.writeFileSync(path.join(root, "c.md"), "c", "utf8");
		assert.equal(getProjectFileEntries(root).some((entry) => entry.relPath === "c.md"), false);
		invalidateProjectFileIndex(root);
		assert.equal(getProjectFileEntries(root).some((entry) => entry.relPath === "c.md"), true);
		invalidateProjectFileIndex();
		assert.ok(getProjectFileEntries(root).length >= 4);
	} finally {
		fs.rmSync(root, { recursive: true, force: true });
	}
});

test("hooks types normalize/serialize rules and hooks store manages both scopes", () => {
	assert.ok(HOOK_EVENT_METAS.length >= 5);
	const normalized = normalizeRule(
		{ id: " r1 ", name: " 改名 ", event: "post_write", command: "  echo ok  ", matcher: " *.md ", timeoutMs: 5000.9, enabled: false, extra: 1 },
		"project",
	);
	assert.deepEqual(normalized, {
		id: "r1",
		name: "改名",
		event: "post_write",
		command: "echo ok",
		matcher: "*.md",
		timeoutMs: 5000,
		enabled: false,
		source: "project",
	});
	assert.equal(normalizeRule({ event: "bogus", command: "echo" }), null);
	assert.equal(normalizeRule({ event: "post_write", command: "   " }), null);
	assert.deepEqual(serializeRule(normalized), {
		id: "r1",
		name: "改名",
		event: "post_write",
		matcher: "*.md",
		command: "echo ok",
		timeoutMs: 5000,
		enabled: false,
	});

	const proj = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-hooks-"));
	try {
		const added = hooksStore.addHookRule("global", null, { event: "post_write", command: "echo global" });
		assert.equal(added.index, 0);
		assert.equal(hooksStore.listHooksByScope("global").length, 1);
		assert.throws(() => hooksStore.getHooksFilePath("project", null), /未绑定项目/);
		assert.deepEqual(hooksStore.listHooksByScope("project", null), []);
		assert.ok(hooksStore.getProjectHooksFile(proj).endsWith(path.join(".yoop", "hooks.json")));
		assert.equal(hooksStore.toggleHookRule("global", null, 0), false);
		assert.equal(hooksStore.listHooksByScope("global")[0].rule.enabled, false);
		assert.equal(hooksStore.toggleHookRule("global", null, 0), true);
		const updated = hooksStore.updateHookRule("global", null, 0, { command: "echo updated", name: "改名" });
		assert.equal(updated.command, "echo updated");
		const moved = hooksStore.moveHookRuleScope("global", proj, 0);
		assert.equal(moved.scope, "project");
		assert.equal(hooksStore.listHooksByScope("global").length, 0);
		assert.equal(hooksStore.listAllHooks(proj).length, 1);

		const rawFile = path.join(proj, ".yoop", "hooks.json");
		assert.throws(() => hooksStore.validateHooksJsonText(JSON.stringify({ hooks: "no" })), /缺少 hooks 数组字段/);
		assert.throws(() => hooksStore.validateHooksJsonText(JSON.stringify({ hooks: [{ event: "bad", command: "x" }] })), /第 1 条规则无效/);
		hooksStore.saveHooksJsonRaw(rawFile, JSON.stringify({ hooks: [{ event: "turn_end", command: "echo raw" }] }));
		assert.equal(hooksStore.readRawRulesFromFile(rawFile, "project").length, 1);
		hooksStore.deleteHookRule("project", proj, 0);
		assert.equal(hooksStore.listHooksByScope("project", proj).length, 0);
		assert.match(hooksStore.readHooksJsonRaw(path.join(TMP_HOME, "missing-hooks.json")), /"hooks"/);
	} finally {
		fs.rmSync(proj, { recursive: true, force: true });
	}
});

test("model hints, path safety, prompt file helpers and cache helpers behave on edge inputs", () => {
	assert.ok(getModelSizeHint({ provider: "deepseek", id: "deepseek-flash" }));
	assert.ok(getModelSizeHint({ provider: "qwen", id: "qwen-14b" }));
	assert.equal(getModelSizeHint({ provider: "anthropic", id: "claude-sonnet" }), null);
	assert.equal(getModelSizeHint(null), null);

	const root = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-path-"));
	try {
		const file = path.join(root, "inside.md");
		fs.writeFileSync(file, "x", "utf8");
		assert.equal(resolveToolPath("@inside.md", root), path.resolve(root, "inside.md"));
		assert.equal(resolveToolPath(pathToFileURL(file).href, root), path.resolve(file));
		assert.equal(resolveToolPath("~/note.md", root), path.join(os.homedir(), "note.md"));
		assert.equal(resolveToolPath("", root), null);
		assert.equal(resolveToolPath(123, root), null);
		assert.equal(isPathInside(file, root), true);
		assert.equal(isPathInside(path.join(root, "..", "outside.md"), root), false);

		const textFile = path.join(root, "hot.md");
		fs.writeFileSync(textFile, "第一版", "utf8");
		assert.equal(promptFiles.readTextHot(textFile), "第一版");
		fs.writeFileSync(textFile, "第二版内容更长", "utf8");
		assert.equal(promptFiles.readTextHot(textFile), "第二版内容更长");
		promptFiles.clearTextCache(textFile);
		assert.equal(promptFiles.readTextHot(path.join(root, "missing.md")), "");
		const jsonFile = path.join(root, "item.json");
		fs.writeFileSync(jsonFile, JSON.stringify({ id: "i1", order: 2 }), "utf8");
		assert.equal(promptFiles.readJsonHot(jsonFile).id, "i1");
		fs.writeFileSync(jsonFile, "{bad", "utf8");
		assert.equal(promptFiles.readJsonHot(jsonFile), null);
		const dir = path.join(root, "json-dir");
		fs.mkdirSync(dir);
		fs.writeFileSync(path.join(dir, "a.json"), JSON.stringify({ id: "b", order: 2 }), "utf8");
		fs.writeFileSync(path.join(dir, "b.json"), JSON.stringify({ id: "a", order: 1 }), "utf8");
		fs.writeFileSync(path.join(dir, "skip.txt"), "x", "utf8");
		assert.deepEqual(promptFiles.loadJsonDirHot(dir).map((r) => r.id), ["a", "b"]);
		const saved = path.join(root, "saved.json");
		promptFiles.saveRawPromptJsonFile(saved, "fallback-id", JSON.stringify({ content: "x" }));
		assert.equal(JSON.parse(fs.readFileSync(saved, "utf8")).id, "fallback-id");
		assert.throws(() => promptFiles.saveRawPromptJsonFile(saved, "id", "[]"), /提示词 JSON 必须是对象/);
		const identityFile = path.join(root, "identity.json");
		fs.writeFileSync(identityFile, JSON.stringify({ content: "正常", armorBreakContent: "破甲" }), "utf8");
		assert.equal(promptFiles.readIdentityJsonContent(identityFile, false), "正常");
		assert.equal(promptFiles.readIdentityJsonContent(identityFile, true), "破甲");
		assert.equal(promptFiles.asString(5, "fb"), "fb");
		assert.deepEqual(promptFiles.asStringArray([" a ", "", 3]), ["a", "3"]);
		assert.deepEqual(promptFiles.asTieredWords({ strict: ["甲"], repeat: "x" }), { strict: ["甲"], repeat: [], frequent: [] });
		assert.equal(promptFiles.asModuleType("ban-words"), "ban-words");
		assert.equal(promptFiles.asModuleType("weird"), "prompt");
	} finally {
		fs.rmSync(root, { recursive: true, force: true });
	}
});

test("prompt seeding populates a fresh home once and keeps user taste edits", () => {
	const prev = process.env.YOOP_HOME;
	const fresh = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-seed-"));
	process.env.YOOP_HOME = fresh;
	try {
		ensureDefaultPromptFiles();
		const paths = getYoopPaths();
		assert.ok(fs.existsSync(paths.identityPromptFile));
		assert.ok(fs.readdirSync(paths.mainPromptsDir).length > 0);
		assert.ok(fs.readdirSync(paths.modulesDir).length > 0);
		assert.equal(fs.readFileSync(paths.tasteFile, "utf8"), DEFAULT_TASTE_TEMPLATE);
		fs.writeFileSync(paths.tasteFile, "我的口味", "utf8");
		ensureDefaultPromptFiles();
		assert.equal(fs.readFileSync(paths.tasteFile, "utf8"), "我的口味");
	} finally {
		process.env.YOOP_HOME = prev;
		fs.rmSync(fresh, { recursive: true, force: true });
	}
});

test("PromptStateCache caches snapshots and invalidates on theme or config changes", () => {
	const baseSettings = { uiLanguage: "zh-CN", defaultCotLanguage: "zh-CN", defaultMainPrompt: "anti-fish-bagu", defaultModules: [], defaultPermission: "ask", defaultThinkingLevel: "medium", thinkingDisplay: "collapsed", autoCleanThinking: false, identityArmorBreak: false, externalEditor: "", disabledSkills: [] };
	const themeRoot = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-cache-"));
	const themeFile = path.join(themeRoot, "theme.md");
	fs.writeFileSync(themeFile, "主题一", "utf8");
	const project = {
		root: themeRoot,
		metaDir: "",
		configFile: "",
		themeFile,
		config: { name: "缓存书", mainPrompt: null, modules: null },
		theme: "主题一",
	};
	try {
		const cache = new PromptStateCache(() => project, () => baseSettings);
		const first = cache.get();
		assert.equal(first.state.themeText, "主题一");
		assert.ok(first.mainPromptLabel.length > 0);
		assert.equal(cache.get(), first, "unchanged inputs must reuse cached snapshot");
		fs.writeFileSync(themeFile, "主题二", "utf8");
		project.theme = "主题二";
		const second = cache.get();
		assert.notEqual(second, first);
		assert.equal(second.state.themeText, "主题二");
		cache.invalidate();
		const third = cache.get();
		assert.notEqual(third, second);
	} finally {
		fs.rmSync(themeRoot, { recursive: true, force: true });
	}
});

test("session-hooks trust gate, lifecycle hook emission, and readonly suppression", async () => {
	const proj = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-sessionhooks-"));
	const script = path.join(TMP_HOME, "session-hook.cjs");
	fs.writeFileSync(script, "console.log('session-hook-ok');\n", "utf8");
	try {
		const loaded = initYoopProject(proj, { name: "hook-book" });
		const project = loadProject(proj) ?? loaded;
		hooksStore.addHookRule("project", proj, { event: "session_start", command: "echo project-hook" });
		assert.equal(isProjectHooksTrusted(proj), false);
		const notices = [];
		const fakeOverlays = {
			async confirmDialog() {
				return false;
			},
		};
		await ensureProjectHooksTrusted(project, fakeOverlays, zhT, (msg, level) => notices.push([level, msg]));
		assert.equal(isProjectHooksTrusted(proj), false);
		assert.equal(notices.at(-1)[0], "warn");
		fakeOverlays.confirmDialog = async () => true;
		await ensureProjectHooksTrusted(project, fakeOverlays, zhT, (msg, level) => notices.push([level, msg]));
		assert.equal(isProjectHooksTrusted(proj), true);
		assert.equal(notices.at(-1)[0], "ok");
		await ensureProjectHooksTrusted(project, null, zhT, (msg, level) => notices.push([level, msg]));
		assert.equal(notices.length, 2, "already trusted project must not prompt again");

		hooksStore.addHookRule("global", null, { event: "session_start", command: `"${process.execPath}" "${script}"` });
		const hookNotices = [];
		emitSessionLifecycleHook({
			event: "session_start",
			projectRoot: proj,
			sessionId: "s-p6test",
			permissionTier: "readonly",
			appendNotice: (msg, level) => hookNotices.push([level, msg]),
		});
		assert.equal(hookNotices.length, 0, "readonly tier must not run hooks");
		emitSessionLifecycleHook({
			event: "session_start",
			projectRoot: proj,
			sessionId: "s-p6test",
			permissionTier: "ask",
			appendNotice: (msg, level) => hookNotices.push([level, msg]),
		});
		assert.ok(hookNotices.some(([, msg]) => msg.includes("session-hook-ok")));
		emitSessionLifecycleHook({
			event: "session_start",
			projectRoot: null,
			sessionId: "s-p6test",
			permissionTier: "ask",
			appendNotice: (msg, level) => hookNotices.push([level, msg]),
		});
	} finally {
		fs.rmSync(proj, { recursive: true, force: true });
	}
});

test.after(() => {
	fs.rmSync(TMP_HOME, { recursive: true, force: true });
});
