import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-home-"));
const tmpShared = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-shared-"));
const tmpProj = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-proj-"));
process.env.YOOP_HOME = tmpHome;
process.env.YOOP_SHARED_SKILLS_DIR = tmpShared;

const promptsMod = await import("../dist/core/prompts.js");
const { t } = await import("../dist/core/i18n.js");
const zhT = (key, vars) => t("zh-CN", key, vars);
const skillsMod = await import("../dist/core/skills.js");
const diffMod = await import("../dist/core/diff.js");
const banMod = await import("../dist/core/ban-words.js");
const { FileFingerprintStore } = await import("../dist/core/fingerprint.js");
const { evaluateToolCallGuard, evaluateToolResultGuard } = await import("../dist/agent/tool-guard.js");
const { getAtFileSuggestions } = await import("../dist/ui/autocomplete.js");
const { ThinkingBlockController } = await import("../dist/ui/thinking-block.js");
const askMod = await import("../dist/ui/ask/i18n.js");
const { runPromptMenu } = await import("../dist/ui/menus/prompt-menu.js");
const { createStatusBarComponent } = await import("../dist/ui/status-bar.js");
const { YoopApp } = await import("../dist/ui/app.js");

const FS_METHODS = [
	"existsSync",
	"statSync",
	"lstatSync",
	"readdirSync",
	"readFileSync",
	"mkdirSync",
	"copyFileSync",
	"writeFileSync",
	"renameSync",
	"unlinkSync",
];

function countFsCalls(fn) {
	const originals = {};
	const counts = {};
	for (const name of FS_METHODS) {
		originals[name] = fs[name];
		counts[name] = 0;
		fs[name] = (...args) => {
			counts[name]++;
			return originals[name].apply(fs, args);
		};
	}
	try {
		const result = fn();
		const total = Object.values(counts).reduce((a, b) => a + b, 0);
		return { result, counts, total };
	} finally {
		for (const name of FS_METHODS) fs[name] = originals[name];
	}
}

function makeGuardCtx(overrides = {}) {
	return {
		projectRoot: tmpProj,
		buildSystemPrompt: () => "sys",
		getPermissionState: () => ({ tier: "auto" }),
		getPromptState: () => ({
			mainPromptId: "concise-free",
			moduleIds: [],
			moduleOptions: {},
			defaultCotLanguage: "zh-CN",
			themeText: "",
		}),
		fingerprintStore: new FileFingerprintStore(),
		onConfirmWrite: async () => true,
		...overrides,
	};
}

function withYoopHome(home, fn) {
	const prev = process.env.YOOP_HOME;
	process.env.YOOP_HOME = home;
	try {
		return fn();
	} finally {
		if (prev === undefined) delete process.env.YOOP_HOME;
		else process.env.YOOP_HOME = prev;
	}
}

test("edit guard reads Pi edits[] for ban-word scanning and diff preview", async () => {
	const file = path.join(tmpProj, "edit.md");
	fs.writeFileSync(file, "第一行\n旧的第二行\n第三行\n", "utf8");

	const rejectCtx = makeGuardCtx({
		getPromptState: () => ({
			mainPromptId: "concise-free",
			moduleIds: ["hard-ban-words"],
			moduleOptions: {
				"hard-ban-words": { injectInPrompt: true, onWriteAction: "reject", customWords: ["禁用词甲"] },
			},
			defaultCotLanguage: "zh-CN",
			themeText: "",
		}),
	});
	rejectCtx.fingerprintStore.recordFromDisk(file);

	const blocked = await evaluateToolCallGuard(
		{
			toolName: "edit",
			input: { path: "edit.md", edits: [{ oldText: "旧的第二行", newText: "这里是禁用词甲。" }] },
		},
		rejectCtx,
	);
	assert.equal(blocked?.block, true);
	assert.ok(blocked?.reason.includes("禁用词甲"));

	const warnings = [];
	const warnCtx = makeGuardCtx({
		onBanWordsWarning: (ev) => warnings.push(ev),
		getPromptState: () => ({
			mainPromptId: "concise-free",
			moduleIds: ["hard-ban-words"],
			moduleOptions: {
				"hard-ban-words": { injectInPrompt: true, onWriteAction: "warn", customWords: ["提示词乙"] },
			},
			defaultCotLanguage: "zh-CN",
			themeText: "",
		}),
	});
	warnCtx.fingerprintStore.recordFromDisk(file);
	const warnResult = await evaluateToolResultGuard(
		{
			toolName: "edit",
			input: { path: "edit.md", edits: [{ oldText: "旧的第二行", newText: "这里有提示词乙。" }] },
			isError: false,
			content: [{ type: "text", text: "ok" }],
		},
		warnCtx,
	);
	assert.ok(warnResult?.content.some((p) => p.text?.includes("[禁词提醒: 命中 提示词乙")));
	assert.deepEqual(warnings[0]?.hits, ["提示词乙"]);

	let seenReq = null;
	const askCtx = makeGuardCtx({
		getPermissionState: () => ({ tier: "ask" }),
		onConfirmWrite: async (req) => {
			seenReq = req;
			return true;
		},
	});
	askCtx.fingerprintStore.recordFromDisk(file);
	await evaluateToolCallGuard(
		{
			toolName: "edit",
			input: {
				path: "edit.md",
				edits: [
					{ oldText: "旧的第二行", newText: "新的第二行\n新增行" },
					{ oldText: "第三行", newText: "第三行改" },
				],
			},
		},
		askCtx,
	);
	assert.ok(seenReq?.diffPreview, "ask-tier edit must include diff preview");
	assert.equal(seenReq.diffPreview.added, 3);
	assert.equal(seenReq.diffPreview.removed, 2);
	assert.ok(seenReq.diffPreview.lines.some((l) => l.kind === "add" && l.text.includes("新的第二行")));
	assert.ok(seenReq.diffPreview.lines.some((l) => l.kind === "add" && l.text.includes("第三行改")));

	const multi = diffMod.previewMutationDiff("edit", file, {
		edits: [
			{ oldText: "第一行", newText: "第一行改" },
			{ oldText: "第三行", newText: "第三行改" },
		],
	});
	assert.ok(multi);
	assert.equal(multi.removed, 2);
	assert.equal(multi.added, 2);
	assert.deepEqual(
		diffMod.extractEditReplacements({
			edits: [
				{ oldText: "a", newText: "b" },
				{ oldText: "c", newText: "d" },
			],
		}),
		[
			{ oldText: "a", newText: "b" },
			{ oldText: "c", newText: "d" },
		],
	);
	assert.equal(diffMod.previewMutationDiff("edit", file, { oldText: "旧的第二行", newText: "旧字段不再读取" }), null);

	const crlfFile = path.join(tmpProj, "crlf.md");
	fs.writeFileSync(crlfFile, "第一行\r\n旧的第二行\r\n", "utf8");
	const crlfDiff = diffMod.previewMutationDiff("edit", crlfFile, {
		edits: [{ oldText: "旧的第二行", newText: "新的第二行" }],
	});
	assert.ok(crlfDiff, "CRLF file edit must still produce a diff preview");
	assert.equal(crlfDiff.removed, 1);
	assert.equal(crlfDiff.added, 1);
});

test("/prompt preview and composeSystemPromptForState share PromptState mapping incl. disabledSkills", async () => {
	promptsMod.ensureDefaultPromptFiles();
	skillsMod.ensureDefaultSkills();

	const state = {
		mainPromptId: "concise-free",
		moduleIds: [],
		moduleOptions: {},
		defaultCotLanguage: "zh-CN",
		themeText: "",
		identityArmorBreak: false,
		disabledSkills: ["web-search"],
	};
	const composed = promptsMod.composeSystemPromptForState(state, { projectRoot: tmpProj });
	assert.ok(composed.includes("<available_skills>"));
	assert.ok(!composed.includes("<name>web-search</name>"));

	const previews = [];
	let calls = 0;
	const project = {
		root: tmpProj,
		metaDir: path.join(tmpProj, ".yoop"),
		configFile: path.join(tmpProj, ".yoop", "config.json"),
		themeFile: path.join(tmpProj, ".yoop", "theme.md"),
		config: { name: "测试书", mainPrompt: null, modules: null },
		theme: "",
	};
	const ctx = {
		getProject: () => project,
		getEffectivePromptState: () => state,
		t: (k) => k,
		overlays: {
			async selectMenu() {
				calls++;
				return calls === 1 ? "preview" : null;
			},
			async showPreview(title, content) {
				previews.push({ title, content });
			},
		},
	};
	await runPromptMenu(ctx);
	assert.equal(previews.length, 1);
	assert.ok(!previews[0].content.includes("<name>web-search</name>"), "preview must hide disabled skills");
});

test("diff treats trailing newline as terminator, not an extra blank line", () => {
	const single = diffMod.buildLineDiffPreview(null, "a\n");
	assert.equal(single.added, 1);
	assert.equal(single.lines.length, 1);
	assert.equal(single.lines[0].text, "+ a");

	const modified = diffMod.buildLineDiffPreview("a\n", "b\n");
	assert.equal(modified.added, 1);
	assert.equal(modified.removed, 1);
	assert.ok(modified.lines.every((l) => l.text !== "  " && l.text !== "+ " && l.text !== "- "));

	const ctxDiff = diffMod.buildLineDiffPreview("a\nb\n", "a\nc\n");
	assert.ok(ctxDiff.lines.some((l) => l.kind === "ctx" && l.text === "  a"));
	assert.ok(ctxDiff.lines.every((l) => l.text !== "  "));
});

test("ask overlay uses the 17-locale dictionary and en titles contain no CJK", () => {
	assert.equal(askMod.askT("en", "title.table"), "Table review");
	assert.equal(askMod.askT("zh-CN", "title.pick"), "单选");
	assert.notEqual(askMod.askT("ja", "title.pick"), "Pick", "ask overlay must use the locale dictionary, not an English fallback");
	for (const key of askMod.ASK_STR_KEYS) {
		assert.ok(!/[\u3400-\u9fff]/.test(askMod.askT("en", key, { n: 1, row: "r", q: "q", a: "a", note: "n", list: "l", i: 1 })), `ask EN '${key}' must not contain CJK`);
	}
});

test("getModelSizeHint uses token matching and does not misreport Gemini/MiniMax", () => {
	const hint = promptsMod.getModelSizeHint;
	assert.equal(hint({ provider: "google", id: "gemini-2.5-pro" }), null);
	assert.equal(hint({ provider: "openrouter", id: "google/gemini-2.5-pro" }), null);
	assert.equal(hint({ provider: "minimax-cn", id: "MiniMax-M3" }), null);
	assert.equal(hint({ provider: "gemini", id: "gemini-2.5-flash" })?.includes("Flash"), true);
	assert.ok(hint({ provider: "deepseek", id: "deepseek-v4.1-flash" }));
	assert.ok(hint({ provider: "lmstudio", id: "ornith-1.5-9b-uncensored" }));
	assert.ok(hint({ provider: "openai", id: "gpt-4o-mini" }));
});

test("streaming thinking wraps only a tail window in collapsed mode and wraps incrementally in expanded mode", () => {
	const captured = [];
	class FakeText {
		constructor(text) {
			this.text = text;
			captured.push(text.length);
		}
		render() {
			return this.text.split("\n");
		}
	}
	class FakeMouseRegion {
		constructor(inner) {
			this.inner = inner;
		}
		render(width) {
			return this.inner.render(width);
		}
	}
	const tuiLib = { Text: FakeText, MouseRegion: FakeMouseRegion };
	const tui = { requestRender() {} };
	const children = [];
	const transcript = {
		addChild(c) {
			children.push(c);
		},
		clear() {
			children.length = 0;
		},
	};
	const ctrl = new ThinkingBlockController(tuiLib, tui, transcript, () => "collapsed", zhT);
	ctrl.startStreaming();
	const lines = Array.from({ length: 1000 }, (_, i) => `思考行-${i}-` + "内容".repeat(20));
	ctrl.appendDelta(lines.join("\n"));
	captured.length = 0;
	const rendered = children.flatMap((c) => c.render(80));
	assert.ok(rendered.some((l) => l.includes("思考行-999")), "tail content must render");
	assert.ok(captured.length > 0);
	assert.ok(Math.max(...captured) < 4000, `collapsed streaming must not wrap full text, got ${Math.max(...captured)} chars`);

	const children2 = [];
	const transcript2 = {
		addChild(c) {
			children2.push(c);
		},
		clear() {
			children2.length = 0;
		},
	};
	const ctrl2 = new ThinkingBlockController(tuiLib, tui, transcript2, () => "collapsed", zhT);
	ctrl2.startStreaming();
	ctrl2.appendDelta("单行思考" + "长".repeat(20000) + "TAIL");
	captured.length = 0;
	const rendered2 = children2.flatMap((c) => c.render(80));
	assert.ok(rendered2.some((l) => l.includes("TAIL")));
	assert.ok(Math.max(...captured) <= 2048, `collapsed single long line must be windowed, got ${Math.max(...captured)} chars`);

	const children3 = [];
	const transcript3 = {
		addChild(c) {
			children3.push(c);
		},
		clear() {
			children3.length = 0;
		},
	};
	const ctrl3 = new ThinkingBlockController(tuiLib, tui, transcript3, () => "expanded", zhT);
	ctrl3.startStreaming();
	ctrl3.appendDelta(lines.join("\n"));
	captured.length = 0;
	const rendered3 = children3.flatMap((c) => c.render(80));
	assert.ok(rendered3.some((l) => l.includes("思考行-0")), "expanded streaming must render first line");
	assert.ok(rendered3.some((l) => l.includes("思考行-999")), "expanded streaming must render last line");
	assert.ok(captured.length > 0);
	assert.ok(Math.max(...captured) < 4000, `expanded streaming must wrap per line, got ${Math.max(...captured)} chars`);
	captured.length = 0;
	ctrl3.appendDelta("新增尾字");
	const rendered3After = children3.flatMap((c) => c.render(80));
	assert.ok(rendered3After.some((l) => l.includes("新增尾字")), "appended tail must render");
	assert.equal(captured.length, 1, "expanded streaming delta must only re-wrap the active tail line");
	assert.equal(captured[0], lines[lines.length - 1].length + 4, "only active tail line length should be re-wrapped");
});

test("@ file suggestions cache the index and invalidate on write tool results", async () => {
	const proj = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-at-"));
	try {
		fs.writeFileSync(path.join(proj, "a.md"), "a", "utf8");
		const first = getAtFileSuggestions(proj, "", false);
		assert.ok(first.some((s) => s.description === "a.md"));
		const second = countFsCalls(() => getAtFileSuggestions(proj, "a", false));
		assert.equal(second.total, 0, `cached @ index must not touch fs: ${JSON.stringify(second.counts)}`);

		fs.writeFileSync(path.join(proj, "b.md"), "b", "utf8");
		assert.ok(!getAtFileSuggestions(proj, "", false).some((s) => s.description === "b.md"));

		const ctx = makeGuardCtx({ projectRoot: proj });
		fs.writeFileSync(path.join(proj, "a.md"), "a2", "utf8");
		ctx.fingerprintStore.recordFromDisk(path.join(proj, "a.md"));
		await evaluateToolResultGuard(
			{ toolName: "write", input: { path: "a.md", content: "a2" }, isError: false, content: [{ type: "text", text: "ok" }] },
			ctx,
		);
		assert.ok(
			getAtFileSuggestions(proj, "", false).some((s) => s.description === "b.md"),
			"write tool result must invalidate cached @ index",
		);
	} finally {
		fs.rmSync(proj, { recursive: true, force: true });
	}
});

test("cached PromptState and status bar render perform zero fs operations", () => {
	const themeFile = path.join(tmpProj, ".yoop", "theme.md");
	fs.mkdirSync(path.dirname(themeFile), { recursive: true });
	fs.writeFileSync(themeFile, "主题正文", "utf8");
	const app = new YoopApp();
	app.project = {
		root: tmpProj,
		metaDir: path.join(tmpProj, ".yoop"),
		configFile: path.join(tmpProj, ".yoop", "config.json"),
		themeFile,
		config: { name: "测试书", mainPrompt: null, modules: null },
		theme: "主题正文",
	};

	const state = app.getEffectivePromptState();
	const second = countFsCalls(() => app.getEffectivePromptState());
	assert.equal(second.total, 0, `cached prompt state must not touch fs: ${JSON.stringify(second.counts)}`);

	const fakeTui = {
		visibleWidth: (s) => s.replace(/\x1b\[[0-9;]*m/g, "").length,
		truncateToWidth: (s, w) => s.slice(0, w),
	};
	const bar = createStatusBarComponent(fakeTui, () => ({
		project: app.project,
		sessionId: "s1",
		permissionTier: "ask",
		promptState: state,
		mainPromptLabel: "预设",
		model: { provider: "x", id: "m" },
		thinkingLevel: "",
		statusText: "",
		isBusy: false,
		t: (k) => k,
		permLabel: (tier) => tier,
	}));
	bar.render(80);
	const render = countFsCalls(() => bar.render(80));
	assert.equal(render.total, 0, `status bar render must not touch fs: ${JSON.stringify(render.counts)}`);
});

test("warm compose does not re-read files and ensureDefaultPromptFiles is once-per-home", () => {
	promptsMod.ensureDefaultPromptFiles();
	skillsMod.ensureDefaultSkills();
	const args = { mainPromptId: "anti-fish-bagu", moduleIds: ["zh-punctuation"], projectRoot: tmpProj };
	promptsMod.composeSystemPrompt(args);
	const warm = countFsCalls(() => promptsMod.composeSystemPrompt(args));
	assert.equal(warm.counts.readFileSync ?? 0, 0, `warm compose must not read files: ${JSON.stringify(warm.counts)}`);
	assert.ok(warm.total <= 60, `warm compose fs ops too high (${warm.total}): ${JSON.stringify(warm.counts)}`);

	const ensureAgain = countFsCalls(() => promptsMod.ensureDefaultPromptFiles());
	assert.equal(ensureAgain.total, 0, `ensure must run once: ${JSON.stringify(ensureAgain.counts)}`);

	assert.equal(typeof banMod.scanTextForBanWordHitsWithEffective, "function");
	const eff = promptsMod.resolveEffectiveBanWords(["hard-ban-words", "feiyu-tics"], {});
	const hits = banMod.scanTextForBanWordHitsWithEffective("说白了，他眼中闪过冷意。", eff);
	assert.ok(hits.some((h) => h.word === "说白了"));
	assert.equal(promptsMod.hasActiveBanWords([]), false);
	assert.equal(promptsMod.hasActiveBanWords(["zh-punctuation"]), false);
	assert.equal(promptsMod.hasActiveBanWords(["hard-ban-words"]), true);
	assert.equal(promptsMod.hasActiveBanWords(["feiyu-tics"]), true);
});

test("seed sync upgrades untouched old seeds, preserves user edits, and notifies once", async () => {
	const seedMod = await import("../dist/core/seed.js");
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-seed-"));
	try {
		const src = path.join(root, "seed-new.md");
		fs.writeFileSync(src, "v2 seed\n", "utf8");
		const home = path.join(root, "home");
		const dst = path.join(home, "prompts", "x.md");
		fs.mkdirSync(path.dirname(dst), { recursive: true });
		fs.writeFileSync(dst, "v1 seed\n", "utf8");
		const oldHash = crypto.createHash("sha256").update(fs.readFileSync(dst)).digest("hex");
		const newHash = crypto.createHash("sha256").update(fs.readFileSync(src)).digest("hex");
		fs.writeFileSync(
			path.join(home, "seed-state.json"),
			JSON.stringify({ version: "1.0.4", files: { "prompts/x.md": oldHash }, preserved: {} }),
			"utf8",
		);

		withYoopHome(home, () => {
			const summary = seedMod.syncSeedFiles([{ relPath: "prompts/x.md", srcPath: src }]);
			assert.deepEqual(summary.updated, ["prompts/x.md"]);
			assert.equal(fs.readFileSync(dst, "utf8"), "v2 seed\n");
			assert.deepEqual(seedMod.takeSeedPreservedFiles(), []);
			const state = JSON.parse(fs.readFileSync(path.join(home, "seed-state.json"), "utf8"));
			assert.equal(state.version, JSON.parse(fs.readFileSync("package.json", "utf8")).version);
			assert.equal(state.files["prompts/x.md"], newHash);
		});

		// User-modified file: preserved + reported once across repeated startups
		const home2 = path.join(root, "home2");
		const dst2 = path.join(home2, "prompts", "x.md");
		fs.mkdirSync(path.dirname(dst2), { recursive: true });
		fs.writeFileSync(dst2, "v1 seed + my edit\n", "utf8");
		fs.writeFileSync(
			path.join(home2, "seed-state.json"),
			JSON.stringify({ version: "1.0.4", files: { "prompts/x.md": oldHash }, preserved: {} }),
			"utf8",
		);
		withYoopHome(home2, () => {
			const s1 = seedMod.syncSeedFiles([{ relPath: "prompts/x.md", srcPath: src }]);
			assert.deepEqual(s1.preserved, ["prompts/x.md"]);
			assert.equal(fs.readFileSync(dst2, "utf8"), "v1 seed + my edit\n");
			assert.deepEqual(seedMod.takeSeedPreservedFiles(), ["prompts/x.md"]);

			const s2 = seedMod.syncSeedFiles([{ relPath: "prompts/x.md", srcPath: src }]);
			assert.deepEqual(s2.preserved, []);
			assert.equal(fs.readFileSync(dst2, "utf8"), "v1 seed + my edit\n");
			assert.deepEqual(seedMod.takeSeedPreservedFiles(), []);
		});
	} finally {
		fs.rmSync(root, { recursive: true, force: true });
	}
});

test("ensureDefaultPromptFiles preserves a user-edited seed file on first sync and reports it", async () => {
	const seedMod = await import("../dist/core/seed.js");
	const home = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-mig-"));
	try {
		const identityDst = path.join(home, "prompts", "identity.json");
		fs.mkdirSync(path.dirname(identityDst), { recursive: true });
		fs.writeFileSync(identityDst, JSON.stringify({ content: "我的自定义身份" }), "utf8");
		const preserved = withYoopHome(home, () => {
			promptsMod.ensureDefaultPromptFiles();
			assert.equal(JSON.parse(fs.readFileSync(identityDst, "utf8")).content, "我的自定义身份");
			return seedMod.takeSeedPreservedFiles();
		});
		assert.ok(preserved.includes("prompts/identity.json"));
	} finally {
		fs.rmSync(home, { recursive: true, force: true });
	}
});

test.after(() => {
	fs.rmSync(tmpHome, { recursive: true, force: true });
	fs.rmSync(tmpShared, { recursive: true, force: true });
	fs.rmSync(tmpProj, { recursive: true, force: true });
});
