import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-home-"));
const tmpProj = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-proj-"));
process.env.YOOP_HOME = tmpHome;

const { initYoopProject, isYoopProject, loadProject, saveProjectTheme } = await import("../src/project.mjs");
const {
	composeSystemPrompt,
	ensureDefaultPromptFiles,
	saveTastePrompt,
	listMainPrompts,
	listPromptModules,
	readModuleDetail,
	resolveEffectiveBanWords,
	scanTextForBanWords,
	getModelSizeHint,
} = await import("../src/prompts.mjs");
const { LANGUAGES, t } = await import("../src/i18n.mjs");
const { buildYoopLogo } = await import("../src/theme.mjs");
const { evaluateToolPermission, getActiveToolNamesForTier } = await import("../src/permissions.mjs");
const { FileFingerprintStore, computeContentFingerprint } = await import("../src/fingerprint.mjs");
const { SubagentManager } = await import("../src/subagents.mjs");

test("seeds JSON main prompts (5) and JSON modules (7 incl. ban-words hub + 2 read-only presets + cot-language)", () => {
	ensureDefaultPromptFiles();
	const mains = listMainPrompts();
	const mods = listPromptModules();
	assert.equal(mains.length, 5);
	assert.equal(mods.length, 7);
	assert.ok(mains.every((m) => m.filePath.endsWith(".json")));
	assert.ok(mods.every((m) => m.filePath.endsWith(".json")));
	assert.ok(!mods.some((m) => m.id === "no-list-essay"));

	const hub = mods.find((m) => m.id === "hard-ban-words");
	const feiyu = mods.find((m) => m.id === "feiyu-tics");
	const slop = mods.find((m) => m.id === "ai-slop-preset");
	assert.equal(hub.type, "ban-words");
	assert.equal(hub.editable, true);
	assert.equal(feiyu.type, "ban-words-preset");
	assert.equal(feiyu.editable, false);
	assert.equal(feiyu.target, "hard-ban-words");
	assert.equal(slop.type, "ban-words-preset");
	assert.equal(slop.editable, false);
	assert.equal(slop.target, "hard-ban-words");

	// anti-fish-bagu main prompt must NOT duplicate feiyu-tics phrases
	const antiFish = mains.find((m) => m.id === "anti-fish-bagu");
	assert.ok(!antiFish.content.includes("这个我认"));
	assert.ok(!antiFish.content.includes("手术刀般精准"));
});

test("JSON prompts and modules hot-reload on add, modify, and delete without restart", () => {
	const customMain = path.join(tmpHome, "prompts", "main", "my-style.json");
	const customMod = path.join(tmpHome, "prompts", "modules", "my-mod.json");

	fs.writeFileSync(customMain, JSON.stringify({ id: "my-style", label: "自定义主预设", order: 99, content: "版本一" }), "utf8");
	fs.writeFileSync(customMod, JSON.stringify({ id: "my-mod", label: "自定义模块", summary: "简介不注入", order: 99, content: "模块正文V1" }), "utf8");
	assert.ok(listMainPrompts().some((m) => m.id === "my-style"));
	assert.ok(listPromptModules().some((m) => m.id === "my-mod"));

	let full = composeSystemPrompt({ mainPromptId: "my-style", moduleIds: ["my-mod"], projectRoot: tmpProj });
	assert.ok(full.includes("版本一"));
	assert.ok(full.includes("模块正文V1"));
	assert.ok(!full.includes("简介不注入"));

	// Modify in place (bump mtime by writing different size)
	fs.writeFileSync(customMain, JSON.stringify({ id: "my-style", label: "自定义主预设", order: 99, content: "版本二_已热更新" }), "utf8");
	full = composeSystemPrompt({ mainPromptId: "my-style", moduleIds: ["my-mod"], projectRoot: tmpProj });
	assert.ok(full.includes("版本二_已热更新"));

	// Delete
	fs.unlinkSync(customMain);
	fs.unlinkSync(customMod);
	assert.ok(!listMainPrompts().some((m) => m.id === "my-style"));
	assert.ok(!listPromptModules().some((m) => m.id === "my-mod"));
});

test("unified ban-words merges presets + custom words with deduplication, inject toggle, and scan", () => {
	const moduleIds = ["hard-ban-words", "feiyu-tics", "ai-slop-preset"];
	const moduleOptions = {
		"hard-ban-words": {
			injectInPrompt: true,
			onWriteAction: "reject",
			customWords: ["仿佛", "说白了", "作者专属禁词"],
		},
	};
	const eff = resolveEffectiveBanWords(moduleIds, moduleOptions);
	assert.equal(eff.isEnabled, true);
	// Duplicates ("仿佛", "说白了") must appear only once!
	assert.equal(eff.words.filter((w) => w === "仿佛").length, 1);
	assert.equal(eff.words.filter((w) => w === "说白了").length, 1);
	assert.ok(eff.wordSources.get("仿佛").has("通用 AI 味禁词"));
	assert.ok(eff.wordSources.get("仿佛").has("自定义"));
	assert.ok(eff.words.includes("作者专属禁词"));

	// Injected only ONCE via hard-ban-words (presets not injected separately)
	const promptOn = composeSystemPrompt({ mainPromptId: "anti-fish-bagu", moduleIds, moduleOptions, projectRoot: tmpProj });
	assert.equal(promptOn.split("【禁用词与句式】").length - 1, 1);
	assert.ok(promptOn.includes("作者专属禁词"));
	assert.ok(promptOn.includes("这个我认"));

	// injectInPrompt = false removes prompt block while write-time scanner still works
	const promptOff = composeSystemPrompt({
		mainPromptId: "anti-fish-bagu",
		moduleIds,
		moduleOptions: { "hard-ban-words": { ...moduleOptions["hard-ban-words"], injectInPrompt: false } },
		projectRoot: tmpProj,
	});
	assert.ok(!promptOff.includes("【禁用词与句式】"));
	const hits = scanTextForBanWords("他微微一笑，说白了就是作者专属禁词。", moduleIds, moduleOptions);
	assert.ok(hits.includes("微微"));
	assert.ok(hits.includes("说白了"));
	assert.ok(hits.includes("作者专属禁词"));
});

test("cot-language module resolves selected language and excludes summary from prompt", () => {
	const full = composeSystemPrompt({
		mainPromptId: "concise-free",
		moduleIds: ["cot-language"],
		moduleOptions: { "cot-language": { language: "bo" } },
		themeText: "",
		projectRoot: tmpProj,
	});
	assert.ok(full.includes("བོད་ཡིག"));
	assert.ok(!full.includes("指定模型内部推理（思维链）使用的母语"));
	const detail = readModuleDetail("cot-language", { moduleOptions: { "cot-language": { language: "ja" } } });
	assert.ok(detail.summary.length > 0);
	assert.ok(detail.resolvedContent.includes("日本語"));
});

test("supports all 17 requested UI languages, /thinking command label, and updated logo tagline", () => {
	const expected = ["zh-CN", "zh-TW", "ja", "en", "vi", "es", "ru", "ko", "id", "hi", "bo", "mn", "ug", "fr", "th", "eo", "tr"];
	assert.deepEqual(LANGUAGES.map((l) => l.code), expected);
	for (const code of expected) {
		assert.ok(t(code, "tagline").length > 0, `missing tagline for ${code}`);
		assert.ok(t(code, "settings").length > 0, `missing settings for ${code}`);
		assert.ok(t(code, "uiLanguage").length > 0, `missing uiLanguage for ${code}`);
		assert.ok(t(code, "cotLanguage").length > 0, `missing cotLanguage for ${code}`);
		assert.ok(t(code, "cmd_thinking").length > 0, `missing cmd_thinking for ${code}`);
	}
	assert.ok(buildYoopLogo(t("zh-CN", "tagline")).join("\n").includes("开启你的Yarn Loop"));
});

test("project binding initializes .yoop with default ask permission and theme.md", () => {
	const proj = initYoopProject(tmpProj, { name: "测试书" });
	assert.equal(isYoopProject(tmpProj), true);
	assert.equal(proj.config.permission, "ask");
	assert.ok(fs.existsSync(path.join(tmpProj, ".yoop", "theme.md")));
	assert.equal(loadProject(tmpProj).config.name, "测试书");
});

test("composes all 4 prompt layers in correct order", () => {
	saveTastePrompt("叙述骨架用干净书面语，情绪落点切口语。");
	saveProjectTheme(tmpProj, "边塞孤城悬疑，黄沙粗粝，忌网络梗。");
	const full = composeSystemPrompt({
		mainPromptId: "anti-fish-bagu",
		moduleIds: ["zh-punctuation", "mobile-linebreaks"],
		themeText: fs.readFileSync(path.join(tmpProj, ".yoop", "theme.md"), "utf8"),
		projectRoot: tmpProj,
	});
	const idxMain = full.indexOf("只推进");
	const idxPunct = full.indexOf("中文符号");
	const idxMobile = full.indexOf("手机分行字数规范");
	const idxTaste = full.indexOf("## 个人喜好");
	const idxTheme = full.indexOf("## 本项目主题");
	assert.ok(idxMain >= 0);
	assert.ok(idxMain < idxPunct);
	assert.ok(idxPunct < idxMobile);
	assert.ok(idxMobile < idxTaste);
	assert.ok(idxTaste < idxTheme);
});

test("enforces 3-tier permissions with bash hard-disabled in ask tier and boundary guard", () => {
	assert.deepEqual(getActiveToolNamesForTier("readonly", true), ["read", "ls", "find", "grep", "subagent"]);
	assert.deepEqual(getActiveToolNamesForTier("ask", true), ["read", "ls", "find", "grep", "write", "edit", "subagent"]);
	assert.deepEqual(getActiveToolNamesForTier("auto", false), ["read", "ls", "find", "grep", "write", "edit", "subagent"]);
	assert.deepEqual(getActiveToolNamesForTier("auto", true), ["read", "ls", "find", "grep", "write", "edit", "bash", "subagent"]);

	assert.equal(evaluateToolPermission({ toolName: "subagent", input: {}, tier: "readonly", projectRoot: tmpProj }).action, "allow");
	assert.equal(evaluateToolPermission({ toolName: "ls", input: {}, tier: "readonly", projectRoot: tmpProj }).action, "allow");
	assert.equal(evaluateToolPermission({ toolName: "ls", input: { path: path.join(os.tmpdir(), "outside") }, tier: "auto", projectRoot: tmpProj }).action, "block");
	assert.equal(evaluateToolPermission({ toolName: "find", input: { pattern: "*.md" }, tier: "ask", projectRoot: tmpProj }).action, "allow");
	assert.equal(evaluateToolPermission({ toolName: "grep", input: { pattern: "foo" }, tier: "ask", projectRoot: tmpProj }).action, "allow");
	assert.equal(evaluateToolPermission({ toolName: "bash", input: { command: "ls" }, tier: "ask", projectRoot: tmpProj }).action, "block");
	assert.equal(evaluateToolPermission({ toolName: "write", input: { path: "ch1.md", content: "hi" }, tier: "ask", projectRoot: tmpProj }).action, "confirm");
	assert.equal(evaluateToolPermission({ toolName: "write", input: { path: path.join(os.tmpdir(), "outside.md"), content: "hi" }, tier: "auto", projectRoot: tmpProj }).action, "block");
	assert.equal(evaluateToolPermission({ toolName: "edit", input: { path: "ch1.md" }, tier: "readonly", projectRoot: tmpProj }).action, "block");
	assert.equal(evaluateToolPermission({ toolName: "read", input: { path: "ch1.md" }, tier: "readonly", projectRoot: tmpProj }).action, "allow");
});

test("oh-my-pi style file fingerprint blocks unread and externally modified files", () => {
	const store = new FileFingerprintStore();
	const chapter = path.join(tmpProj, "chapter1.md");
	const newFile = path.join(tmpProj, "chapter2.md");

	assert.equal(store.checkBeforeMutation(newFile, "write").ok, true);
	assert.equal(store.checkBeforeMutation(newFile, "edit").code, "MISSING");

	fs.writeFileSync(chapter, "第一行\r\n第二行\r\n", "utf8");
	assert.equal(store.checkBeforeMutation(chapter, "write").code, "UNREAD");
	assert.equal(store.checkBeforeMutation(chapter, "edit").code, "UNREAD");

	const entry = store.recordFromDisk(chapter);
	assert.equal(entry.hash, computeContentFingerprint("第一行\n第二行\n").hash);
	assert.equal(store.checkBeforeMutation(chapter, "edit").ok, true);

	fs.writeFileSync(chapter, "第一行\n第二行\n", "utf8");
	assert.equal(store.checkBeforeMutation(chapter, "edit").ok, true);

	fs.writeFileSync(chapter, "第一行\n作者手动改了第二行\n", "utf8");
	const stale = store.checkBeforeMutation(chapter, "edit");
	assert.equal(stale.ok, false);
	assert.equal(stale.code, "STALE");
	assert.notEqual(stale.expectedTag, stale.liveTag);

	store.recordFromDisk(chapter);
	assert.equal(store.checkBeforeMutation(chapter, "edit").ok, true);
});

test("subagent manager tracks running state, abort, and clear", () => {
	const events = [];
	const mgr = new SubagentManager({ onChange: (snap) => events.push(snap) });
	let aborted = false;
	const rec = mgr.createRecord({ role: "大纲师", task: "梳理第二卷", mainPrompt: "concise-free", readOnly: true, modelId: "test-model" });
	rec.abortFn = () => { aborted = true; };
	assert.equal(mgr.hasRunning(), true);
	mgr.abortAll();
	assert.equal(aborted, true);
	assert.equal(mgr.hasRunning(), false);
	assert.equal(mgr.getSnapshot()[0].status, "aborted");
	mgr.clearFinished();
	assert.equal(mgr.getSnapshot().length, 0);
	assert.ok(events.length >= 2);
});

test("warns on flash/small models", () => {
	assert.ok(getModelSizeHint({ provider: "deepseek", id: "deepseek-v4.1-flash" }));
	assert.ok(getModelSizeHint({ provider: "lmstudio", id: "ornith-1.5-9b-uncensored" }));
	assert.equal(getModelSizeHint({ provider: "anthropic", id: "claude-opus-5.5" }), null);
});

test.after(() => {
	fs.rmSync(tmpHome, { recursive: true, force: true });
	fs.rmSync(tmpProj, { recursive: true, force: true });
});
