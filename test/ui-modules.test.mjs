import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const TMP_HOME = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-ui-home-"));
process.env.YOOP_HOME = TMP_HOME;

const { t } = await import("../dist/core/i18n.js");
const { loadGlobalSettings } = await import("../dist/core/paths.js");
const { FILE_FINGERPRINT_PREFIX } = await import("../dist/core/fingerprint.js");
const { appendUserMessageToTranscript, buildMainLayout, makeScrollToEndIndicator, renderHeaderBanner, replayTranscriptEntries } = await import(
	"../dist/ui/layout.js"
);
const { SubagentPanelRenderer } = await import("../dist/ui/subagent-panel.js");
const { cycleAndSaveThinkingDisplay, executeThinkCleanAction, nextThinkingDisplayMode, runPromptWithOptionalAutoClean } = await import(
	"../dist/ui/think-clean-action.js"
);
const { ToolCardController } = await import("../dist/ui/tool-cards.js");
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
class FakeSpacer {
	invalidate() {}
	render() {
		return [""];
	}
}
class FakeMarkdown {
	constructor(text) {
		this.text = String(text);
	}
	setText(text) {
		this.text = String(text);
	}
	invalidate() {}
	render() {
		return this.text.split("\n");
	}
}
class FakeContainer {
	constructor() {
		this.children = [];
	}
	addChild(child) {
		this.children.push(child);
	}
	clear() {
		this.children.length = 0;
	}
	invalidate() {}
	render(width = 80) {
		return this.children.flatMap((child) => child.render(width));
	}
}
class FakeScrollView {
	constructor(component, options) {
		this.component = component;
		this.options = options;
	}
	invalidate() {}
	render(width = 80) {
		return this.component.render(width);
	}
}
class FakeVStack {
	constructor(parts) {
		this.parts = parts;
	}
	invalidate() {}
	render() {
		return [];
	}
}
class FakeEditor {
	constructor(tui, theme, options) {
		this.tui = tui;
		this.theme = theme;
		this.options = options;
		this.onSubmit = null;
		this.history = [];
	}
	addToHistory(text) {
		this.history.push(text);
	}
	invalidate() {}
	render() {
		return [];
	}
}
class FakeBox extends FakeContainer {
	constructor() {
		super();
		this.bg = null;
	}
	setBgFn(fn) {
		this.bg = fn;
	}
}
class FakeMouseRegion {
	constructor(box, handler) {
		this.box = box;
		this.handler = handler;
	}
	invalidate() {}
	render(width = 80) {
		return this.box.render(width);
	}
}
const LAYOUT_TUI_LIB = {
	Container: FakeContainer,
	ScrollView: FakeScrollView,
	VStack: FakeVStack,
	Editor: FakeEditor,
	Text: FakeText,
	Spacer: FakeSpacer,
	Markdown: FakeMarkdown,
};
const CARD_TUI_LIB = { Box: FakeBox, Text: FakeText, Spacer: FakeSpacer, MouseRegion: FakeMouseRegion };

test("layout builds main containers, wires submit, renders banner, replays transcript and scroll indicator", () => {
	const tui = {
		root: null,
		renders: 0,
		setLayoutRoot(root) {
			this.root = root;
		},
		requestRender() {
			this.renders++;
		},
	};
	let submitted = null;
	const layout = buildMainLayout(LAYOUT_TUI_LIB, tui, new FakeText("status"), (text) => {
		submitted = text;
	});
	assert.ok(layout.headerBox instanceof FakeContainer);
	assert.ok(layout.transcript instanceof FakeContainer);
	assert.ok(layout.subagentContainer instanceof FakeContainer);
	assert.ok(layout.promptContainer instanceof FakeContainer);
	assert.ok(layout.editor instanceof FakeEditor);
	assert.ok(tui.root instanceof FakeVStack);
	layout.editor.onSubmit("你好");
	assert.equal(submitted, "你好");
	renderHeaderBanner(LAYOUT_TUI_LIB, tui, layout.headerBox, "标语", "提示");
	const header = layout.headerBox.render(80).join("\n");
	assert.ok(header.includes("提示"));
	assert.ok(tui.renders >= 1);
	appendUserMessageToTranscript(LAYOUT_TUI_LIB, tui, layout.transcript, "用户正文");
	assert.ok(layout.transcript.render(80).join("\n").includes("用户正文"));
	const historyThinking = [];
	replayTranscriptEntries(
		LAYOUT_TUI_LIB,
		tui,
		layout.transcript,
		[
			{ role: "user", text: "第一问" },
			{ role: "assistant", text: "第一答", thinking: "历史思路" },
			{ role: "assistant", text: "", thinking: "仅思路" },
		],
		{ addHistoricalBlock: (text) => historyThinking.push(text) },
	);
	const transcript = layout.transcript.render(80).join("\n");
	assert.ok(transcript.includes("第一问"));
	assert.ok(transcript.includes("第一答"));
	assert.deepEqual(historyThinking, ["历史思路", "仅思路"]);
	assert.ok(makeScrollToEndIndicator("zh-CN")().includes(t("zh-CN", "scrollBottom")));
});
test("subagent panel renders empty state, running/done/error rows and mode tags", () => {
	const tui = {
		renders: 0,
		requestRender() {
			this.renders++;
		},
	};
	const container = new FakeContainer();
	const renderer = new SubagentPanelRenderer({ Text: FakeText }, tui, container, zhT);
	renderer.render([]);
	assert.equal(container.children.length, 0);
	assert.equal(tui.renders, 1);

	const now = Date.now();
	renderer.render([
		{ id: "s1", role: "试写A", task: "写开头", readOnly: true, modelId: "m1", status: "running", startedAt: now - 1000, endedAt: null, currentTool: "write ch1.md", preview: "预览片段", chars: 12, output: "", error: "" },
		{ id: "s2", role: "考据", task: "查设定", readOnly: false, modelId: "", status: "done", startedAt: now - 2000, endedAt: now, currentTool: "", preview: "结果片段", chars: 30, output: "结果", error: "" },
		{ id: "s3", role: "校对", task: "校对", readOnly: true, modelId: "unknown", status: "error", startedAt: now - 500, endedAt: now, currentTool: "", preview: "", chars: 0, output: "", error: "模型超时" },
	]);
	const rendered = container.render(100).join("\n");
	assert.ok(rendered.includes("1/3"));
	assert.ok(rendered.includes("试写A"));
	assert.ok(rendered.includes("write ch1.md"));
	assert.ok(rendered.includes("考据"));
	assert.ok(rendered.includes("结果片段"));
	assert.ok(rendered.includes("模型超时"));
	assert.ok(rendered.includes(zhT("readOnly")));
	assert.ok(rendered.includes(zhT("writable")));
});

test("think-clean action cycles display mode, validates args/runtime, and strips thinking with status/abort wiring", async () => {
	assert.equal(nextThinkingDisplayMode("collapsed"), "expanded");
	assert.equal(nextThinkingDisplayMode("expanded"), "hidden");
	assert.equal(nextThinkingDisplayMode("hidden"), "collapsed");

	const globalSettings = { ...loadGlobalSettings(), thinkingDisplay: "collapsed" };
	const applied = [];
	const notices = [];
	cycleAndSaveThinkingDisplay(
		globalSettings,
		{ applyGlobalMode: (mode) => applied.push(mode) },
		zhT,
		(msg, level) => notices.push([level, msg]),
	);
	assert.equal(globalSettings.thinkingDisplay, "expanded");
	assert.deepEqual(applied, ["expanded"]);
	assert.equal(loadGlobalSettings().thinkingDisplay, "expanded");
	assert.equal(notices.at(-1)[0], "info");

	const invalidNotices = [];
	await executeThinkCleanAction({
		session: {},
		modelRuntime: null,
		rawArgs: "0",
		promptState: { moduleIds: [], moduleOptions: {}, defaultCotLanguage: "zh-CN" },
		thinkingBlocks: null,
		t: zhT,
		setStatusText: () => {},
		setAbortController: () => {},
		appendNotice: (msg, level) => invalidNotices.push([level, msg]),
	});
	assert.equal(invalidNotices.at(-1)[0], "warn");
	await executeThinkCleanAction({
		session: {},
		modelRuntime: null,
		rawArgs: "",
		promptState: { moduleIds: [], moduleOptions: {}, defaultCotLanguage: "zh-CN" },
		thinkingBlocks: null,
		t: zhT,
		setStatusText: () => {},
		setAbortController: () => {},
		appendNotice: (msg, level) => invalidNotices.push([level, msg]),
	});
	assert.equal(invalidNotices.at(-1)[0], "err");
	assert.equal(invalidNotices.at(-1)[1], zhT("runtimeNotReady"));

	const entries = [
		{ id: "u1", type: "message", message: { role: "user", content: [{ type: "text", text: "写第一章" }] } },
		{
			id: "a1",
			type: "message",
			message: {
				role: "assistant",
				content: [
					{ type: "thinking", thinking: "杂乱思考", thinkingSignature: "reasoning_content" },
					{ type: "text", text: "第一章正文" },
				],
			},
		},
	];
	const edits = [];
	const custom = [];
	const session = {
		model: { provider: "p", id: "m" },
		sessionManager: {
			getBranch: () => entries,
			appendContextEdit: (id, replacement) => edits.push([id, replacement]),
			appendCustomEntry: (type, data) => custom.push([type, data]),
			buildSessionProjection: () => ({ entries: [], messages: [] }),
		},
		agent: { state: { messages: [] } },
	};
	const statuses = [];
	const aborts = [];
	const cleaned = [];
	const stripNotices = [];
	await executeThinkCleanAction({
		session,
		modelRuntime: null,
		rawArgs: "--strip",
		promptState: { moduleIds: [], moduleOptions: {}, defaultCotLanguage: "zh-CN" },
		thinkingBlocks: { applyCleanUpdates: (updates) => cleaned.push(...updates) },
		t: zhT,
		setStatusText: (text) => statuses.push(text),
		setAbortController: (ac) => aborts.push(ac),
		appendNotice: (msg, level) => stripNotices.push([level, msg]),
	});
	assert.equal(stripNotices.at(-1)[0], "ok");
	assert.equal(edits.length, 1);
	assert.equal(edits[0][0], "a1");
	assert.equal(custom.length, 1);
	assert.equal(cleaned.length, 1);
	assert.equal(aborts[0] instanceof AbortController, true);
	assert.equal(aborts.at(-1), null);
	assert.equal(statuses.at(-1), "");

	const prompted = [];
	await runPromptWithOptionalAutoClean({
		text: "继续写",
		session: { prompt: async (text) => prompted.push(text) },
		modelRuntime: null,
		autoClean: true,
		shouldSkipAutoClean: () => true,
		getPromptState: () => ({ moduleIds: [], moduleOptions: {}, defaultCotLanguage: "zh-CN" }),
		thinkingBlocks: null,
		t: zhT,
		setStatusText: () => {},
		setAbortController: () => {},
		appendNotice: () => {},
	});
	assert.deepEqual(prompted, ["继续写"]);
});

test("tool cards render headers, fingerprint previews, error truncation, expansion and clear", () => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-cards-"));
	try {
		const tui = {
			renders: 0,
			requestRender() {
				this.renders++;
			},
		};
		const transcript = new FakeContainer();
		const plain = (box) => box.render(100).join("\n").replace(/\x1b\[[0-9;]*m/g, "");
		const cards = new ToolCardController(CARD_TUI_LIB, tui, transcript, () => root, zhT);
		cards.startTool("c1", "edit", { path: "chapters/ch1.md" });
		assert.equal(transcript.children.length, 2);
		const region1 = transcript.children[1];
		assert.ok(region1 instanceof FakeMouseRegion);
		cards.finishTool("c1", false, {
			content: [{ type: "text", text: `${FILE_FINGERPRINT_PREFIX} tag123 · 12 行]\n其他输出` }],
		});
		const editCard = plain(region1.box);
		assert.ok(editCard.includes("chapters/ch1.md"));
		assert.ok(editCard.includes(FILE_FINGERPRINT_PREFIX));

		cards.startTool("c2", "read", { path: "a.md", offset: 2, limit: 3 });
		const region2 = transcript.children[3];
		cards.finishTool("c2", true, "line1\nline2\nline3\nline4\nline5\nline6");
		const errorCard = plain(region2.box);
		assert.ok(errorCard.includes("a.md:2-4"));
		assert.ok(errorCard.includes("line4"));
		assert.ok(errorCard.includes("(2 more lines"));

		cards.toggleExpandedAll();
		const expandedError = plain(region2.box);
		assert.ok(expandedError.includes("line6"));
		assert.equal(expandedError.includes("more lines"), false);
		cards.toggleExpandedAll();
		assert.equal(plain(region2.box).includes("line6"), false);

		const clickResult = region2.handler({ type: "click", button: "left" });
		assert.deepEqual(clickResult, { handled: true });
		assert.ok(plain(region2.box).includes("line6"));

		cards.startTool("c3", "ask_table", { title: "校对表", rows: [{ label: "a" }, { label: "b" }] });
		const askCard = plain(transcript.children[5].box);
		assert.ok(askCard.includes("校对表"));

		cards.finishTool("missing", false, "ignored");
		cards.startTool(undefined, "bash", { command: "echo  hello" });
		cards.clear();
		cards.toggleExpandedAll();
		assert.equal(transcript.children.length, 8);
	} finally {
		fs.rmSync(root, { recursive: true, force: true });
	}
});

test.after(() => {
	fs.rmSync(TMP_HOME, { recursive: true, force: true });
});
