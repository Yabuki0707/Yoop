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
