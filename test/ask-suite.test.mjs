import test from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";

const {
	ASK_TOOL_NAMES,
	validateQuestions,
	validateTree,
	validateTable,
	pickEnvelope,
	picksEnvelope,
	formEnvelope,
	treeEnvelope,
	tableEnvelope,
} = await import("../dist/core/ask-schema.js");
const { evaluateToolPermission, getActiveToolNamesForTier } = await import("../dist/core/permissions.js");
const { createAskTheme, createPageWidget, escOrClear } = await import("../dist/ui/ask/screens.js");
const { FormComponent } = await import("../dist/ui/ask/form.js");
const { TreeComponent } = await import("../dist/ui/ask/tree.js");
const { TableComponent } = await import("../dist/ui/ask/table.js");

function makeMockTuiLib() {
	class MockInput {
		constructor() {
			this.value = "";
			this.focused = false;
		}
		getValue() { return this.value; }
		setValue(v) { this.value = v; }
		handleInput(d) {
			if (d === "\x7f") this.value = this.value.slice(0, -1);
			else this.value += d;
		}
		render() { return [this.value]; }
	}
	class MockText {
		constructor(text) { this.text = text; }
		render() { return this.text.split("\n"); }
	}
	const KEY_MAP = {
		escape: "\x1b",
		enter: "\r",
		up: "\x1b[A",
		down: "\x1b[B",
		left: "\x1b[D",
		"alt+left": "\x1b\x1b[D",
		tab: "\t",
		space: " ",
	};
	return {
		Input: MockInput,
		Text: MockText,
		CURSOR_MARKER: "",
		visibleWidth: (s) => s.replace(/\x1b\[[0-9;]*m/g, "").length,
		truncateToWidth: (s, w) => s.slice(0, w),
		matchesKey: (data, key) => data === (KEY_MAP[key] ?? key),
	};
}

test("semantic validation rejects reserved labels, duplicates, multiple recommended, orphans, and cycles", () => {
	assert.equal(validateQuestions({ question: "题材？", options: [{ label: "悬疑", recommended: true }, { label: "科幻" }] }).ok, true);
	assert.equal(validateQuestions({ question: "题材？", options: [{ label: "其他" }, { label: "科幻" }] }).code, "reserved_label");
	assert.equal(validateQuestions({ question: "题材？", options: [{ label: "Other" }, { label: "科幻" }] }).code, "reserved_label");
	assert.equal(validateQuestions({ question: "题材？", options: [{ label: "Type something." }, { label: "科幻" }] }).code, "reserved_label");
	assert.equal(validateQuestions({ question: "题材？", options: [{ label: "输入内容" }, { label: "科幻" }] }).code, "reserved_label");
	assert.equal(validateQuestions({ question: "题材？", options: [{ label: "悬疑" }, { label: "悬疑" }] }).code, "duplicate_option_label");
	assert.equal(validateQuestions({ question: "题材？", options: [{ label: "" }, { label: "科幻" }] }).code, "empty_label");
	assert.equal(validateQuestions({ question: "题材？", options: [{ label: "A", recommended: true }, { label: "B", recommended: true }] }).code, "multiple_recommended");
	assert.equal(validateQuestions({ questions: [{ question: "Q1", options: [{ label: "A" }, { label: "B" }] }, { question: "Q1", options: [{ label: "C" }, { label: "D" }] }] }).code, "duplicate_question");

	// Valid converging DAG
	assert.equal(
		validateTree({
			root: "r",
			nodes: [
				{ id: "r", question: "Root", options: [{ label: "A", next: "end" }, { label: "B", next: "end" }] },
				{ id: "end", question: "End", options: [{ label: "X" }, { label: "Y" }] },
			],
		}).ok,
		true,
	);
	assert.equal(validateTree({ root: "missing", nodes: [{ id: "r", question: "R", options: [{ label: "A" }, { label: "B" }] }] }).code, "unknown_node");
	assert.equal(
		validateTree({
			root: "r",
			nodes: [{ id: "r", question: "R", options: [{ label: "A", next: "ghost" }, { label: "B" }] }],
		}).code,
		"unknown_node",
	);
	assert.equal(
		validateTree({
			root: "r",
			nodes: [
				{ id: "r", question: "R", options: [{ label: "A" }, { label: "B" }] },
				{ id: "o", question: "Orphan", options: [{ label: "X" }, { label: "Y" }] },
			],
		}).code,
		"orphan_node",
	);
	assert.equal(
		validateTree({
			root: "r",
			nodes: [
				{ id: "r", question: "R", options: [{ label: "A", next: "b" }, { label: "B" }] },
				{ id: "b", question: "B", options: [{ label: "Back", next: "r" }, { label: "Stop" }] },
			],
		}).code,
		"cycle",
	);

	assert.equal(validateTable({ rows: [{ label: "第1章" }, { label: "第2章" }] }).ok, true);
	assert.equal(validateTable({ rows: [{ label: "第1章" }] }).code, "bad_rows");
	assert.equal(validateTable({ rows: [{ label: "第1章" }, { label: "第1章" }] }).code, "duplicate_row");
});

test("response envelopes format pick, picks, form (incl. all-blank submit), tree, and table", () => {
	assert.ok(pickEnvelope("Q?", { kind: "option", answer: "A", note: "why" }, "A").content[0].text.includes("recommended"));
	assert.ok(pickEnvelope("Q?", { kind: "other", answer: "mine" }).content[0].text.includes("custom answer"));
	assert.equal(pickEnvelope("Q?", null).details.cancelled, true);

	assert.ok(picksEnvelope("Q?", { kind: "option", answer: "A, B", selected: ["A", "B"], note: "n" }).content[0].text.includes('"A", "B"'));

	const blankForm = formEnvelope(["Q1", "Q2"], [null, null]);
	assert.equal(blankForm.details.submitted, true);
	assert.equal(blankForm.details.unanswered.length, 2);
	const partialForm = formEnvelope(["Q1", "Q2"], [{ kind: "option", answer: "A" }, null]);
	assert.ok(partialForm.content[0].text.includes("Unanswered"));

	assert.ok(treeEnvelope({ steps: [{ nodeId: "r", question: "R", label: "A" }], ended: "completed" }).content[0].text.includes("completed"));
	assert.ok(treeEnvelope({ steps: [], ended: "custom", custom: "no", abortedAt: "R" }).content[0].text.includes("custom answer"));

	const tbl = tableEnvelope({ rows: [{ row: "R1", verdict: "approve", note: "ok" }, { row: "R2", verdict: null }], cancelled: false });
	assert.ok(tbl.content[0].text.includes("approved"));
	assert.ok(tbl.content[0].text.includes("1 row(s) left unmarked"));
});

test("SingleChoiceWidget and MultiChoiceWidget handle recommended, space, note/other, and esc", () => {
	const tuiLib = makeMockTuiLib();
	const theme = createAskTheme();
	const single = createPageWidget(
		{
			question: "视角？",
			multi: false,
			options: [
				{ label: "第一人称" },
				{ label: "第三人称", recommended: true },
			],
		},
		tuiLib,
		theme,
		"zh-CN",
	);
	assert.equal(single.cursor, 1); // lands on recommended
	single.handleInput("1");
	assert.equal(single.cursor, 0); // moves cursor without selecting
	assert.equal(single.confirm(), null);
	single.handleInput(" "); // select option 0
	single.handleInput("偏冷峻");
	assert.deepEqual(single.confirm(), { kind: "option", answer: "第一人称", note: "偏冷峻" });
	assert.equal(escOrClear(single, "zh-CN"), "cleared");
	assert.equal(escOrClear(single, "zh-CN"), "cancel");

	single.handleInput(" "); // deselect
	single.handleInput("群像切换");
	assert.deepEqual(single.confirm(), { kind: "other", answer: "群像切换" });

	const multi = createPageWidget(
		{ question: "风格？", multi: true, options: [{ label: "悬疑" }, { label: "荒诞" }] },
		tuiLib,
		theme,
		"zh-CN",
	);
	multi.handleInput(" ");
	multi.handleInput("\x1b[B");
	multi.handleInput(" ");
	const ma = multi.confirm();
	assert.deepEqual(ma?.selected, ["悬疑", "荒诞"]);
});

test("FormComponent voids later answers when editing an earlier tab", () => {
	const tuiLib = makeMockTuiLib();
	let result = null;
	const form = new FormComponent(
		[
			{ question: "Q1", multi: false, options: [{ label: "A" }, { label: "B" }] },
			{ question: "Q2", multi: false, options: [{ label: "X" }, { label: "Y" }] },
		],
		["一", "二"],
		tuiLib,
		createAskTheme(),
		"zh-CN",
		(r) => { result = r; },
	);
	form.handleInput(" ");
	form.handleInput("\r"); // Q1=A -> tab 1
	form.handleInput(" ");
	form.handleInput("\r"); // Q2=X -> submit tab
	form.handleInput("\x1b[D"); // back to Q2
	form.handleInput("\x1b[D"); // back to Q1
	form.handleInput("\x1b[B");
	form.handleInput(" "); // change to B
	form.handleInput("\r"); // voids Q2
	const rendered = form.render(80).join("\n");
	assert.ok(rendered.includes("作废"));
	form.handleInput("\t"); // to submit tab
	form.handleInput("\r");
	assert.equal(result?.answers[0]?.answer, "B");
	assert.equal(result?.answers[1], null);
});

test("TreeComponent shows leads, pops stack on back, and aborts on custom answer", () => {
	const tuiLib = makeMockTuiLib();
	let result = null;
	const nodes = new Map([
		["r", { id: "r", question: "Root?", options: [{ label: "Go", next: "n2" }, { label: "End" }] }],
		["n2", { id: "n2", question: "Next?", options: [{ label: "Done" }, { label: "Quit" }] }],
	]);
	const tree = new TreeComponent(nodes, "r", tuiLib, createAskTheme(), "zh-CN", (r) => { result = r; });
	const rootText = tree.render(80).join("\n");
	assert.ok(rootText.includes("约剩"));
	assert.ok(rootText.includes("分支结束"));

	tree.handleInput(" ");
	tree.handleInput("\r"); // -> n2
	tree.handleInput("\x1b[D"); // back to r
	tree.handleInput("custom!");
	tree.handleInput("\r");
	assert.equal(result?.ended, "custom");
	assert.equal(result?.custom, "custom!");
});

test("TableComponent supports 1-4 verdicts, row annotation, and two-step unmarked submit", () => {
	const tuiLib = makeMockTuiLib();
	let result = null;
	const table = new TableComponent(
		"审校",
		"逐行标记",
		[{ label: "第一章" }, { label: "第二章" }],
		tuiLib,
		createAskTheme(),
		"zh-CN",
		(r) => { result = r; },
	);
	table.handleInput("1"); // approve row 0
	table.handleInput("\r"); // open note row
	table.handleInput("不错");
	table.handleInput("\r"); // save & return
	table.handleInput("\x1b[B"); // row 1
	table.handleInput("\x1b[B"); // note row
	table.handleInput("\x1b[B"); // submit row
	table.handleInput("\r"); // first enter -> nudge
	assert.equal(result, null);
	assert.ok(table.render(80).join("\n").includes("再次按 enter"));
	table.handleInput("\r"); // second enter -> submit
	assert.equal(result?.rows[0].verdict, "approve");
	assert.equal(result?.rows[0].note, "不错");
	assert.equal(result?.rows[1].verdict, null);
});

test("all 6 ask_* tools are allowed in readonly, ask, and auto tiers for main session", () => {
	const proj = os.tmpdir();
	for (const tier of ["readonly", "ask", "auto"]) {
		const tools = getActiveToolNamesForTier(tier, true);
		for (const name of ASK_TOOL_NAMES) {
			assert.ok(tools.includes(name), `${name} missing in ${tier}`);
			assert.equal(evaluateToolPermission({ toolName: name, input: {}, tier, projectRoot: proj }).action, "allow");
		}
	}
	// Subagent default (includeInteractive=false) excludes ask_* tools
	const subTools = getActiveToolNamesForTier("readonly");
	for (const name of ASK_TOOL_NAMES) {
		assert.ok(!subTools.includes(name));
	}
});
