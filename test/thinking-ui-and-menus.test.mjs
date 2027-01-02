import test from "node:test";
import assert from "node:assert/strict";
import { loadTui } from "../dist/agent/pi-bridge.js";
import { extractTranscriptMessages } from "../dist/agent/session-history.js";
import { t } from "../dist/core/i18n.js";
import { OptionList } from "../dist/ui/option-list.js";
import { ThinkingBlockController } from "../dist/ui/thinking-block.js";
import { SessionStreamController } from "../dist/ui/session-events.js";
import { makeOverlayCard } from "../dist/ui/overlay-modals.js";
import { showAndCopyAgentPrompt } from "../dist/ui/session-actions.js";
import { SLASH_COMMANDS, dispatchSlashCommand } from "../dist/ui/commands.js";

const zhT = (key, vars) => t("zh-CN", key, vars);

function createStubTui() {
	return {
		renders: 0,
		requestRender() {
			this.renders++;
		},
	};
}

test("OptionList highlights selected row with full-width bg, aligns description, handles arrows/enter/PgDn", () => {
	const list = new OptionList(
		[
			{ value: "a", label: "主 Agent 模型", description: "deepseek-v4" },
			{ value: "b", label: "默认子代理模型", description: "跟随主 Agent" },
			{ value: "c", label: "备用模型", description: "未设置" },
			{ value: "d", label: "管理厂商预设", description: "18 家" },
			{ value: "e", label: "第五项", description: "滚动测试" },
		],
		3,
		{
			selectedPrefix: (s) => `<P>${s}</P>`,
			selectedText: (s) => `<SEL>${s}</SEL>`,
			description: (s) => `<D>${s}</D>`,
			scrollInfo: (s) => `<S>${s}</S>`,
			noMatch: (s) => s,
		},
		{
			visibleWidth: (s) => s.replace(/\x1b\[[0-9;]*m/g, "").length,
			truncateToWidth: (s, w) => s.slice(0, w),
		},
		zhT("noMatch"),
	);

	let picked = null;
	list.onSelect = (item) => {
		picked = item.value;
	};
	const lines = list.render(60);
	assert.ok(lines[0].includes("\x1b[48;"), "selected option row must have a background highlight bar");
	assert.ok(lines[0].includes("主 Agent 模型"));
	assert.ok(lines[0].includes("deepseek-v4"));
	assert.ok(!lines[1].includes("\x1b[48;"), "unselected row must not use selected background bar");
	assert.ok(lines[lines.length - 1].includes("1/5"), "scroll indicator must show position");

	list.handleInput("\x1b[B");
	assert.equal(list.getSelectedItem().value, "b");
	list.handleInput("\r");
	assert.equal(picked, "b");
});

test("makeOverlayCard renders clean rounded borders around title, content, and footer hint", async () => {
	const tuiLib = await loadTui();
	const card = makeOverlayCard(
		tuiLib,
		"设置",
		"全局",
		new tuiLib.Text("选项一\n选项二", 0, 0),
		"↑↓ · Enter · Esc",
	);
	const rendered = card.render(56).map((l) => l.replace(/\x1b\[[0-9;]*m/g, ""));
	assert.ok(rendered[0].startsWith("╭"), "top border must use rounded box drawing");
	assert.ok(rendered[0].endsWith("╮"));
	assert.ok(rendered[rendered.length - 1].startsWith("╰"), "bottom border must use rounded box drawing");
	assert.ok(rendered[rendered.length - 1].endsWith("╯"));
	assert.ok(rendered.some((l) => l.startsWith("│") && l.includes("选项一")));
	assert.ok(rendered.some((l) => l.startsWith("├") && l.endsWith("┤")));
});

test("showAndCopyAgentPrompt renders inside a visually distinct tinted block with header and no side borders", async () => {
	const tuiLib = await loadTui();
	const tui = createStubTui();
	const transcript = new tuiLib.Container();
	const notices = [];
	showAndCopyAgentPrompt(tuiLib, tui, transcript, "请阅读 SKILL.md 并调用 yoop。", zhT, (m, l) => {
		notices.push([m, l]);
	});
	const lines = transcript.render(70);
	const plain = lines.map((l) => l.replace(/\x1b\[[0-9;]*m/g, ""));
	assert.ok(plain.some((l) => l.includes("外部 Agent 提示词")), "must include clear visual header label");
	const contentLine = lines.find((l) => l.includes("请阅读 SKILL.md"));
	assert.ok(contentLine, "must render prompt text inline");
	assert.ok(contentLine.includes("\x1b[48;"), "prompt block must have distinct background tint");
	assert.ok(!contentLine.replace(/\x1b\[[0-9;]*m/g, "").trimStart().startsWith("│"), "must not put vertical box borders on selectable text lines");
});

test("ThinkingBlockController streams native thinking, folds on finish, and toggles display modes", async () => {
	const tuiLib = await loadTui();
	const tui = createStubTui();
	const transcript = new tuiLib.Container();
	let mode = "expanded";
	const ctrl = new ThinkingBlockController(tuiLib, tui, transcript, () => mode, zhT);

	const stream = new SessionStreamController(
		tuiLib,
		tui,
		transcript,
		{ startTool() {}, finishTool() {} },
		zhT,
		() => {},
		undefined,
		undefined,
		undefined,
		ctrl,
	);

	stream.handleEvent({ type: "message_start", message: { role: "assistant" } });
	stream.handleEvent({ type: "message_update", assistantMessageEvent: { type: "thinking_start" } });
	stream.handleEvent({ type: "message_update", assistantMessageEvent: { type: "thinking_delta", delta: "先确定雨夜开场" } });
	let rendered = transcript.render(72).map((l) => l.replace(/\x1b\[[0-9;]*m/g, "")).join("\n");
	assert.ok(rendered.includes("先确定雨夜开场"), "native thinking delta must be visible during streaming");

	stream.handleEvent({ type: "message_update", assistantMessageEvent: { type: "thinking_end" } });
	stream.handleEvent({ type: "message_update", assistantMessageEvent: { type: "text_delta", delta: "雨砸在窗纸上。" } });
	stream.handleEvent({ type: "message_end", message: { role: "assistant", stopReason: "stop" } });

	mode = "collapsed";
	ctrl.applyGlobalMode("collapsed");
	rendered = transcript.render(72).map((l) => l.replace(/\x1b\[[0-9;]*m/g, "")).join("\n");
	assert.ok(!rendered.includes("先确定雨夜开场"), "collapsed mode must fold thinking body");
	assert.ok(rendered.includes("思考"), "collapsed header must still remain visible");

	mode = "hidden";
	ctrl.applyGlobalMode("hidden");
	rendered = transcript.render(72).map((l) => l.replace(/\x1b\[[0-9;]*m/g, "")).join("\n");
	assert.ok(!rendered.includes("先确定雨夜开场"));
	assert.ok(!rendered.includes("思考"));

	mode = "expanded";
	ctrl.applyGlobalMode("expanded");
	rendered = transcript.render(72).map((l) => l.replace(/\x1b\[[0-9;]*m/g, "")).join("\n");
	assert.ok(rendered.includes("先确定雨夜开场"));
});

test("extractTranscriptMessages captures assistant thinking blocks and /think-clean dispatches args", async () => {
	const entries = extractTranscriptMessages([
		{ role: "user", content: "开头" },
		{
			role: "assistant",
			content: [
				{ type: "thinking", thinking: "构思：先埋伏笔" },
				{ type: "text", text: "他推开了门。" },
			],
		},
	]);
	assert.equal(entries[1].thinking, "构思：先埋伏笔");
	assert.equal(entries[1].text, "他推开了门。");

	assert.ok(SLASH_COMMANDS.includes("think-clean"));
	let gotArg = null;
	await dispatchSlashCommand(
		"/think-clean 3 --strip",
		{ t: (k) => k, overlays: {}, appendNotice() {} },
		{
			onQuit() {},
			async onRestartProject() {},
			async onRetry() {},
			async onCompact() {},
			async onThinkClean(arg) {
				gotArg = arg;
			},
			onAfterBranch() {},
			async onSendPrompt() {},
			onAgentPrompt() {},
		},
	);
	assert.equal(gotArg, "3 --strip");
});

function stripAnsi(s) {
	return s.replace(/\x1b\[[0-9;]*m/g, "");
}

function createClickSpyTuiLib(baseTuiLib) {
	const handlers = [];
	const capturedTexts = [];
	class SpyText extends baseTuiLib.Text {
		constructor(text, paddingX, paddingY, customBgFn) {
			super(text, paddingX, paddingY, customBgFn);
			this.rawText = text;
		}
		render(width) {
			capturedTexts.push(this.rawText);
			return super.render(width);
		}
	}
	class SpyMouseRegion extends baseTuiLib.MouseRegion {
		constructor(child, onMouse) {
			super(child, onMouse);
			handlers.push(onMouse);
		}
	}
	return {
		tuiLib: { ...baseTuiLib, Text: SpyText, MouseRegion: SpyMouseRegion },
		handlers,
		capturedTexts,
		getTextRenderCount: () => capturedTexts.length,
		resetTextRenderCount: () => {
			capturedTexts.length = 0;
		},
	};
}

function assertNoUnpairedSurrogates(text, label) {
	for (let i = 0; i < text.length; i++) {
		const code = text.charCodeAt(i);
		if (code >= 0xd800 && code <= 0xdbff) {
			const next = text.charCodeAt(i + 1);
			assert.ok(next >= 0xdc00 && next <= 0xdfff, `${label}: unpaired high surrogate at ${i}`);
			i++;
		} else {
			assert.ok(!(code >= 0xdc00 && code <= 0xdfff), `${label}: unpaired low surrogate at ${i}`);
		}
	}
}

test("ThinkingBlockController streams full thinking in expanded mode, keeps tail window in collapsed mode, and toggles on click while streaming", async () => {
	const baseTuiLib = await loadTui();
	const { tuiLib, handlers } = createClickSpyTuiLib(baseTuiLib);
	const tui = createStubTui();
	const transcript = new tuiLib.Container();
	let mode = "expanded";
	const ctrl = new ThinkingBlockController(tuiLib, tui, transcript, () => mode, zhT);

	const lines30 = Array.from({ length: 30 }, (_, i) => `第${i + 1}行：${"构思推进".repeat(25)}`);
	const payload = lines30.join("\n");
	assert.ok(payload.length > 2048, "fixture must exceed streaming tail min chars");

	ctrl.startStreaming();
	ctrl.appendDelta(payload);

	let rendered = transcript.render(80).map(stripAnsi).join("\n");
	assert.ok(rendered.includes("第1行："), "expanded streaming must show first line");
	assert.ok(rendered.includes("第15行："), "expanded streaming must show middle line");
	assert.ok(rendered.includes("第30行："), "expanded streaming must show last line");
	assert.ok(!rendered.includes("│ …"), "expanded streaming must not show tail truncation ellipsis");

	const click = handlers[0];
	assert.ok(click, "thinking block must register mouse click handler");
	const clickRes = click({ type: "click", button: "left" });
	assert.deepEqual(clickRes, { handled: true }, "clicking while streaming must be handled");

	rendered = transcript.render(80).map(stripAnsi).join("\n");
	assert.ok(!rendered.includes("第1行："), "clicking expanded streaming block must fold to tail window");
	assert.ok(rendered.includes("第30行："), "compact streaming tail window must keep latest line");
	assert.ok(rendered.includes("│ …"), "compact streaming tail window must show truncation marker");

	ctrl.finishStreaming();
	rendered = transcript.render(80).map(stripAnsi).join("\n");
	assert.ok(!rendered.includes("第30行："), "block folded during streaming must remain folded after finish");

	mode = "collapsed";
	ctrl.applyGlobalMode("collapsed");
	ctrl.startStreaming();
	ctrl.appendDelta(payload);

	rendered = transcript.render(80).map(stripAnsi).join("\n");
	assert.ok(!rendered.includes("第1行："), "collapsed streaming must keep compact tail window");
	assert.ok(rendered.includes("第30行："), "collapsed streaming must keep tail line");
	assert.ok(rendered.includes("│ …"), "collapsed streaming must show truncation marker");

	const clickSecond = handlers[1];
	assert.deepEqual(clickSecond({ type: "click", button: "left" }), { handled: true });
	rendered = transcript.render(80).map(stripAnsi).join("\n");
	assert.ok(rendered.includes("第1行："), "clicking collapsed streaming block must expand to full text");
	assert.ok(!rendered.includes("│ …"), "expanded override during streaming must remove truncation marker");

	ctrl.finishStreaming();
	rendered = transcript.render(80).map(stripAnsi).join("\n");
	assert.ok(rendered.includes("第1行："), "block expanded during streaming must stay expanded after finish");
});

test("ThinkingBlockController caches wrapped committed lines incrementally, preserves blank lines, invalidates on width change and clean updates", async () => {
	const baseTuiLib = await loadTui();
	const { tuiLib, getTextRenderCount, resetTextRenderCount } = createClickSpyTuiLib(baseTuiLib);
	const tui = createStubTui();
	const transcript = new tuiLib.Container();
	const ctrl = new ThinkingBlockController(tuiLib, tui, transcript, () => "expanded", zhT);

	const committed = Array.from({ length: 12 }, (_, i) => `段落${i + 1}：稳定内容`).join("\n");
	ctrl.startStreaming();
	ctrl.appendDelta(`${committed}\n\n尾行甲`);

	let rendered = transcript.render(72).map(stripAnsi).join("\n");
	assert.ok(rendered.includes("段落1：稳定内容"));
	assert.ok(rendered.includes("段落12：稳定内容"));
	assert.ok(rendered.includes("尾行甲"));
	const linesBeforeBlankCheck = transcript.render(72).map(stripAnsi);
	const idx12 = linesBeforeBlankCheck.findIndex((l) => l.includes("段落12：稳定内容"));
	const idxTail = linesBeforeBlankCheck.findIndex((l) => l.includes("尾行甲"));
	assert.equal(idxTail - idx12, 2, "blank line between committed paragraphs and tail must be preserved");

	resetTextRenderCount();
	ctrl.appendDelta("追加内容");
	rendered = transcript.render(72).map(stripAnsi).join("\n");
	assert.ok(rendered.includes("尾行甲追加内容"));
	assert.equal(getTextRenderCount(), 1, "appending to tail line must only re-wrap the tail segment");

	resetTextRenderCount();
	transcript.render(72);
	assert.equal(getTextRenderCount(), 0, "re-rendering unchanged text at same width must hit wrap cache");

	resetTextRenderCount();
	ctrl.appendDelta("   ");
	transcript.render(72);
	assert.equal(getTextRenderCount(), 0, "trailing whitespace delta must not trigger re-wrapping");

	resetTextRenderCount();
	const narrower = transcript.render(32).map(stripAnsi).join("\n");
	assert.ok(narrower.includes("段落1：稳定内容"));
	assert.equal(getTextRenderCount(), 13, "width change must invalidate cache and re-wrap 12 committed + 1 tail segment");

	resetTextRenderCount();
	transcript.invalidate();
	transcript.render(32);
	assert.equal(getTextRenderCount(), 13, "invalidate() must clear wrap cache");

	const fullText = `${committed}\n\n尾行甲追加内容   `;
	ctrl.finishStreaming();
	ctrl.applyCleanUpdates([{ entryId: "e1", rawThinking: fullText, cleanedThinking: "洁净摘要" }]);
	rendered = transcript.render(32).map(stripAnsi).join("\n");
	assert.ok(rendered.includes("洁净摘要"), "clean update must render replacement text");
	assert.ok(!rendered.includes("段落1：稳定内容"), "clean update must invalidate old wrap cache");
});

test("ThinkingBlockController handles CRLF, standalone CR, CR-CR-LF, single-line overflow, surrogate boundary, streaming global mode reset, and stripped click", async () => {
	const baseTuiLib = await loadTui();
	const { tuiLib, handlers, capturedTexts, resetTextRenderCount, getTextRenderCount } = createClickSpyTuiLib(baseTuiLib);
	const tui = createStubTui();
	const transcript = new tuiLib.Container();
	let mode = "expanded";
	const ctrl = new ThinkingBlockController(tuiLib, tui, transcript, () => mode, zhT);

	const longSingle = `开头标记${"中".repeat(2500)}结尾标记`;
	ctrl.startStreaming();
	ctrl.appendDelta(`甲\r乙\r\r\n丙\r\n\r\n${longSingle}`);
	const expandedLines = transcript.render(80).map(stripAnsi);
	const idxA = expandedLines.findIndex((l) => l.includes("甲"));
	const idxB = expandedLines.findIndex((l) => l.includes("乙"));
	const idxC = expandedLines.findIndex((l) => l.includes("丙"));
	assert.ok(idxA >= 0 && idxB === idxA + 1, "standalone CR must split lines");
	assert.equal(idxC - idxB, 2, "CR-CR-LF must preserve blank line");
	const joinedExpanded = expandedLines.join("\n");
	assert.ok(joinedExpanded.includes("开头标记"), "expanded streaming must not clip single long paragraph");
	assert.ok(joinedExpanded.includes("结尾标记"));

	handlers[0]({ type: "click", button: "left" });
	mode = "hidden";
	ctrl.applyGlobalMode("hidden");
	assert.deepEqual(transcript.render(80), [], "applyGlobalMode(hidden) must override streaming click and hide spacer");

	mode = "collapsed";
	ctrl.applyGlobalMode("collapsed");
	assert.ok(!transcript.render(80).map(stripAnsi).join("\n").includes("开头标记"), "collapsed streaming must window");
	mode = "expanded";
	ctrl.applyGlobalMode("expanded");
	assert.ok(transcript.render(80).map(stripAnsi).join("\n").includes("开头标记"), "expanded streaming must show full text again");

	ctrl.finishStreaming();
	const rawFull = `甲\r乙\r\r\n丙\r\n\r\n${longSingle}`;
	ctrl.applyCleanUpdates([{ entryId: "e2", rawThinking: rawFull, cleanedThinking: null }]);
	assert.equal(handlers[0]({ type: "click", button: "left" }), undefined, "stripped block must ignore clicks");

	resetTextRenderCount();
	ctrl.clear();
	transcript.clear();
	mode = "collapsed";
	const emojiPayload = `前缀${"😀".repeat(1500)}尾`;
	ctrl.startStreaming();
	ctrl.appendDelta(emojiPayload);
	const collapsedLines = transcript.render(60).map(stripAnsi);
	assert.ok(collapsedLines.join("\n").includes("尾"));
	assert.ok(getTextRenderCount() === 1, "collapsed streaming must wrap tail window once");
	assert.ok(capturedTexts[0].length < emojiPayload.length, "emoji payload must trigger maxChars windowing");
	assertNoUnpairedSurrogates(capturedTexts[0], "tailSourceLines output");
	assertNoUnpairedSurrogates(collapsedLines.join("\n"), "collapsed rendered output");
});
