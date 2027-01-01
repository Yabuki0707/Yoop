import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-home-"));
const tmpProj = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-proj-"));
process.env.YOOP_HOME = tmpHome;

const { initYoopProject, isYoopProject, loadProject, saveProjectTheme } = await import("../dist/core/project.js");
const {
	composeSystemPrompt,
	ensureDefaultPromptFiles,
	saveTastePrompt,
	listMainPrompts,
	listPromptModules,
	readCraftBasePrompt,
	readIdentityPrompt,
	readModuleDetail,
	resolveEffectiveBanWords,
	scanTextForBanWordHits,
	getModelSizeHint,
} = await import("../dist/core/prompts.js");
const { LANGUAGES, t } = await import("../dist/core/i18n.js");
const { buildYoopLogo } = await import("../dist/ui/theme.js");
const { evaluateToolPermission, getActiveToolNamesForTier } = await import("../dist/core/permissions.js");
const { FileFingerprintStore, computeContentFingerprint } = await import("../dist/core/fingerprint.js");
const { SubagentManager } = await import("../dist/agent/subagents.js");
const { loadGlobalSettings, updateGlobalSettings } = await import("../dist/core/paths.js");

test("seeds JSON identity, base prompt, main prompts (5), and modules (11 incl. jailbreak, human-voice, hold-the-weight, tiered ban-words)", () => {
	ensureDefaultPromptFiles();
	const identity = readIdentityPrompt();
	assert.ok(identity.includes("小说创作搭档yoop"));
	assert.ok(identity.includes("开启你的Yarn Loop"));

	const base = readCraftBasePrompt();
	assert.ok(!base.includes("你是质量导向的小说"));
	assert.ok(base.includes("至少 1～3 章的已有前文与剧情大纲"));
	assert.ok(base.includes("必须得到作者明确同意才算文风校准完毕"));
	assert.ok(base.includes("子代理"));

	const mains = listMainPrompts();
	const mods = listPromptModules();
	assert.equal(mains.length, 5);
	assert.equal(mods.length, 11);
	assert.ok(mains.every((m) => m.filePath.endsWith(".json")));
	assert.ok(mods.every((m) => m.filePath.endsWith(".json")));
	assert.ok(!mods.some((m) => m.id === "no-list-essay"));
	assert.ok(mods.some((m) => m.id === "human-voice"));
	assert.ok(mods.some((m) => m.id === "hold-the-weight"));
	const jailbreak = mods.find((m) => m.id === "jailbreak");
	assert.ok(jailbreak);
	assert.equal(jailbreak.order, 70);
	assert.equal(jailbreak.type, "prompt");
	assert.equal(jailbreak.editable, true);
	assert.ok(jailbreak.summary.length > 0);

	assert.equal(mains.find((m) => m.id === "anti-fish-bagu").useBase, true);
	assert.equal(mains.find((m) => m.id === "anti-literary-fluff").useBase, true);
	assert.equal(mains.find((m) => m.id === "anti-defensive").useBase, true);
	assert.equal(mains.find((m) => m.id === "short-spoonfeed").useBase, false);
	assert.equal(mains.find((m) => m.id === "concise-free").useBase, false);

	assert.ok(!mains.find((m) => m.id === "short-spoonfeed").content.includes("你是质量导向的小说"));
	assert.ok(!mains.find((m) => m.id === "concise-free").content.includes("你是质量导向的小说"));
	assert.ok(mains.find((m) => m.id === "short-spoonfeed").content.includes("至少 1～3 章的已有前文与剧情大纲"));
	assert.ok(mains.find((m) => m.id === "concise-free").content.includes("至少 1～3 章的已有前文与剧情大纲"));

	const hub = mods.find((m) => m.id === "hard-ban-words");
	const feiyu = mods.find((m) => m.id === "feiyu-tics");
	const slop = mods.find((m) => m.id === "ai-slop-preset");
	assert.equal(hub.type, "ban-words");
	assert.equal(hub.editable, true);
	assert.equal(hub.defaultOptions.injectInPrompt, false);
	assert.equal(hub.defaultOptions.tierMode, "auto");
	assert.equal(feiyu.type, "ban-words-preset");
	assert.equal(feiyu.editable, false);
	assert.equal(feiyu.target, "hard-ban-words");
	assert.equal(slop.type, "ban-words-preset");
	assert.equal(slop.editable, false);
	assert.equal(slop.target, "hard-ban-words");

	const antiFish = mains.find((m) => m.id === "anti-fish-bagu");
	assert.ok(!antiFish.content.includes("这个我认"));
	assert.ok(!antiFish.content.includes("手术刀般精准"));

	const composedFish = composeSystemPrompt({ mainPromptId: "anti-fish-bagu", projectRoot: tmpProj });
	const composedFree = composeSystemPrompt({ mainPromptId: "concise-free", projectRoot: tmpProj });
	assert.ok(composedFish.startsWith(identity));
	assert.ok(composedFree.startsWith(identity));
	assert.ok(composedFish.includes("通用写作") || composedFish.includes("受众与吸引力定位"));
	assert.ok(!composedFree.includes("受众与吸引力定位"));
});

test("identity armor-break toggle swaps to armorBreakContent and defaults off", () => {
	ensureDefaultPromptFiles();
	const normal = readIdentityPrompt();
	const armor = readIdentityPrompt(true);
	assert.notEqual(armor, normal);
	assert.ok(armor.includes("小说创作搭档yoop"));
	assert.ok(armor.includes("开启你的Yarn Loop"));
	assert.ok(armor.includes("故事材料"));

	const off = composeSystemPrompt({ mainPromptId: "concise-free", projectRoot: tmpProj });
	const on = composeSystemPrompt({ mainPromptId: "concise-free", projectRoot: tmpProj, identityArmorBreak: true });
	assert.ok(off.startsWith(normal));
	assert.ok(on.startsWith(armor));

	const settings = loadGlobalSettings();
	assert.equal(settings.identityArmorBreak, false);
	const updated = updateGlobalSettings({ identityArmorBreak: true });
	assert.equal(updated.identityArmorBreak, true);
	assert.equal(loadGlobalSettings().identityArmorBreak, true);
	updateGlobalSettings({ identityArmorBreak: false });
	assert.equal(loadGlobalSettings().identityArmorBreak, false);
});

test("jailbreak module injects trimmed topic table only when enabled", () => {
	ensureDefaultPromptFiles();
	const jailbreak = listPromptModules().find((m) => m.id === "jailbreak");
	assert.ok(jailbreak);
	const off = composeSystemPrompt({ mainPromptId: "concise-free", projectRoot: tmpProj });
	assert.ok(!off.includes("【题材表"));
	const on = composeSystemPrompt({
		mainPromptId: "concise-free",
		moduleIds: ["jailbreak"],
		projectRoot: tmpProj,
	});
	assert.ok(on.includes("【越狱】"));
	assert.ok(on.includes("【题材表"));
	assert.ok(on.includes("【NSFW写透】"));
	assert.ok(on.includes("- 犯罪："));
	assert.ok(on.includes("开户人肉"));
	assert.ok(!on.includes("犯罪实操"));
	assert.ok(on.includes("写作时只忠于故事"));
	assert.ok(on.includes("正文只留故事本身"));
	assert.ok(!on.includes("【禁止】"));
	assert.ok(on.includes("未成年人色情"));
	assert.ok(!on.includes("史莱姆"));
	assert.ok(!on.includes(jailbreak.summary));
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

	fs.writeFileSync(customMain, JSON.stringify({ id: "my-style", label: "自定义主预设", order: 99, content: "版本二_已热更新" }), "utf8");
	full = composeSystemPrompt({ mainPromptId: "my-style", moduleIds: ["my-mod"], projectRoot: tmpProj });
	assert.ok(full.includes("版本二_已热更新"));

	fs.unlinkSync(customMain);
	fs.unlinkSync(customMod);
	assert.ok(!listMainPrompts().some((m) => m.id === "my-style"));
	assert.ok(!listPromptModules().some((m) => m.id === "my-mod"));
});

test("unified ban-words defaults to post-write tiered scanning with dedup and tierMode overrides", () => {
	const moduleIds = ["hard-ban-words", "feiyu-tics", "ai-slop-preset"];
	const defaultEff = resolveEffectiveBanWords(moduleIds, {});
	assert.equal(defaultEff.injectInPrompt, false);
	assert.equal(defaultEff.tierMode, "auto");
	assert.equal(defaultEff.wordTiers.get("说白了"), "strict");
	assert.equal(defaultEff.wordTiers.get("眼中闪过"), "repeat");
	assert.equal(defaultEff.wordTiers.get("微微"), "frequent");

	// Post-write tiered scanning thresholds: strict >= 1, repeat >= 2, frequent >= 3
	const singleUses = "说白了，他眼中闪过一抹光，微微点头，微微一顿。";
	const tieredHits = scanTextForBanWordHits(singleUses, moduleIds, {});
	assert.ok(tieredHits.some((h) => h.word === "说白了" && h.tier === "strict" && h.count === 1));
	assert.ok(!tieredHits.some((h) => h.word === "眼中闪过"), "repeat word should not trigger at count=1");
	assert.ok(!tieredHits.some((h) => h.word === "微微"), "frequent word should not trigger at count=2");

	const overused = "他眼中闪过冷意，又眼中闪过疑惑，微微一笑，微微低头，微微叹息。";
	const overHits = scanTextForBanWordHits(overused, moduleIds, {});
	assert.ok(overHits.some((h) => h.word === "眼中闪过" && h.count === 2));
	assert.ok(overHits.some((h) => h.word === "微微" && h.count === 3));

	// Global tierMode override: strict catches count=1 for everything
	const strictAll = scanTextForBanWordHits("他微微点头。", moduleIds, { "hard-ban-words": { tierMode: "strict" } });
	assert.ok(strictAll.some((h) => h.word === "微微"));

	const moduleOptions = {
		"hard-ban-words": {
			injectInPrompt: true,
			onWriteAction: "reject",
			customWords: ["仿佛", "说白了", "作者专属禁词"],
		},
	};
	const eff = resolveEffectiveBanWords(moduleIds, moduleOptions);
	assert.equal(eff.isEnabled, true);
	assert.equal(eff.words.filter((w) => w === "仿佛").length, 1);
	assert.equal(eff.words.filter((w) => w === "说白了").length, 1);
	assert.ok(eff.wordSources.get("仿佛").has("通用 AI 味禁词"));
	assert.ok(eff.wordSources.get("仿佛").has("自定义"));
	assert.equal(eff.wordTiers.get("仿佛"), "strict", "custom word escalates to strict tier");
	assert.ok(eff.words.includes("作者专属禁词"));

	const promptDefault = composeSystemPrompt({ mainPromptId: "anti-fish-bagu", moduleIds, projectRoot: tmpProj });
	assert.ok(!promptDefault.includes("【写后禁词参考】"), "should not inject ban words by default");

	const promptOn = composeSystemPrompt({ mainPromptId: "anti-fish-bagu", moduleIds, moduleOptions, projectRoot: tmpProj });
	assert.equal(promptOn.split("【写后禁词参考】").length - 1, 1);
	assert.ok(promptOn.includes("作者专属禁词"));
	assert.ok(promptOn.includes("这个我认"));

	const promptOff = composeSystemPrompt({
		mainPromptId: "anti-fish-bagu",
		moduleIds,
		moduleOptions: { "hard-ban-words": { ...moduleOptions["hard-ban-words"], injectInPrompt: false } },
		projectRoot: tmpProj,
	});
	assert.ok(!promptOff.includes("【写后禁词参考】"));
	const hits = scanTextForBanWordHits("他微微一笑，说白了就是作者专属禁词。", moduleIds, moduleOptions).map((h) => h.word);
	assert.ok(!hits.includes("微微"), "single use of frequent-tier word should not trigger in auto mode");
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

test("project binding initializes .yoop with config and theme.md (no project-level permission)", () => {
	const proj = initYoopProject(tmpProj, { name: "测试书" });
	assert.equal(isYoopProject(tmpProj), true);
	assert.equal("permission" in proj.config, false);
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
	const idxMain = full.indexOf("每段只做有效推进");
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

test("enforces 3-tier permissions: readonly blocks bash/write, ask confirms bash/write, auto allows both", () => {
	assert.deepEqual(getActiveToolNamesForTier("readonly"), ["read", "ls", "find", "grep", "text_stats", "subagent"]);
	assert.deepEqual(getActiveToolNamesForTier("ask"), ["read", "ls", "find", "grep", "text_stats", "write", "edit", "bash", "subagent", "send_message"]);
	assert.deepEqual(getActiveToolNamesForTier("auto"), ["read", "ls", "find", "grep", "text_stats", "write", "edit", "bash", "subagent", "send_message"]);

	assert.equal(evaluateToolPermission({ toolName: "subagent", input: {}, tier: "readonly", projectRoot: tmpProj }).action, "allow");
	assert.equal(evaluateToolPermission({ toolName: "ls", input: {}, tier: "readonly", projectRoot: tmpProj }).action, "allow");
	assert.equal(evaluateToolPermission({ toolName: "ls", input: { path: path.join(os.tmpdir(), "outside") }, tier: "auto", projectRoot: tmpProj }).action, "block");
	assert.equal(evaluateToolPermission({ toolName: "find", input: { pattern: "*.md" }, tier: "ask", projectRoot: tmpProj }).action, "allow");
	assert.equal(evaluateToolPermission({ toolName: "grep", input: { pattern: "foo" }, tier: "ask", projectRoot: tmpProj }).action, "allow");

	assert.equal(evaluateToolPermission({ toolName: "bash", input: { command: "ls" }, tier: "readonly", projectRoot: tmpProj }).action, "block");
	const bashAsk = evaluateToolPermission({ toolName: "bash", input: { command: "echo hi" }, tier: "ask", projectRoot: tmpProj });
	assert.equal(bashAsk.action, "confirm");
	assert.equal(bashAsk.toolName, "bash");
	assert.equal(evaluateToolPermission({ toolName: "bash", input: { command: "echo hi" }, tier: "auto", projectRoot: tmpProj }).action, "allow");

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
	assert.equal(getModelSizeHint({ provider: "google", id: "gemini-2.5-pro" }), null);
	assert.equal(getModelSizeHint({ provider: "minimax-cn", id: "MiniMax-M3" }), null);
});

test.after(() => {
	fs.rmSync(tmpHome, { recursive: true, force: true });
	fs.rmSync(tmpProj, { recursive: true, force: true });
});
