import test from "node:test";
import assert from "node:assert/strict";
import { loadTui } from "../dist/agent/pi-bridge.js";
import { OverlayManager } from "../dist/ui/overlays.js";
import { createYoopAskUiHandler } from "../dist/ui/ask/runner.js";
import { makeDockedCard } from "../dist/ui/docked-prompt.js";

function createDockTestHarness(tuiLib) {
	const listeners = new Set();
	let focused = null;
	let overlayCount = 0;
	const dockChildren = [];
	const mainEditor = { name: "editor", invalidate() {}, render: () => [] };
	const promptDock = {
		invalidate() {},
		clear() {
			dockChildren.length = 0;
		},
		addChild(ch) {
			dockChildren.push(ch);
		},
		render(w) {
			return dockChildren.flatMap((c) => c.render(w));
		},
	};
	const tui = {
		get focused() {
			return focused;
		},
		get overlayCount() {
			return overlayCount;
		},
		get dockChildren() {
			return dockChildren;
		},
		mainEditor,
		promptDock,
		addInputListener(fn) {
			listeners.add(fn);
			return () => listeners.delete(fn);
		},
		setFocus(comp) {
			focused = comp;
		},
		requestRender() {},
		showOverlay() {
			overlayCount++;
			return {
				hide() {
					overlayCount = Math.max(0, overlayCount - 1);
				},
			};
		},
		emit(data) {
			for (const fn of [...listeners]) {
				const res = fn(data);
				if (res?.consume) return;
			}
			if (focused && typeof focused.handleInput === "function") {
				if (tuiLib.isKeyRelease?.(data)) return;
				focused.handleInput(data);
			}
		},
	};
	const mgr = new OverlayManager({
		tuiLib,
		tui,
		terminal: { rows: 30, columns: 100 },
		mainEditor,
		promptDock,
		isRunning: () => true,
		t: (k) => k,
		getExternalEditor: () => "notepad",
		appendNotice() {},
	});
	return { tui, mgr };
}

test("confirmDialog docks above the editor instead of floating as a centered overlay", async () => {
	const tuiLib = await loadTui();
	const { tui, mgr } = createDockTestHarness(tuiLib);

	const p = mgr.confirmDialog("允许修改", "$ echo hello\n第 2 行说明");
	await new Promise((r) => setImmediate(r));
	assert.equal(tui.overlayCount, 0, "confirmDialog must not open a floating overlay when promptDock is provided");
	assert.equal(tui.dockChildren.length, 1, "confirmDialog must mount inside promptDock");
	assert.equal(mgr.hasActiveOverlay(), true, "global shortcuts should see active docked prompt");

	const rendered = tui.promptDock.render(72).join("\n");
	assert.ok(rendered.includes("允许修改"));
	assert.ok(rendered.includes("$ echo hello"));
	assert.ok(rendered.includes("第 2 行说明"));

	// Kitty release and Ctrl+C must be ignored
	tui.emit("\x1b[1;1:3B");
	tui.emit("\x03");
	assert.equal(tui.dockChildren.length, 1);

	// Down once -> "no", then Kitty Space confirms deny
	tui.emit("\x1b[1;1B");
	tui.emit("\x1b[1;1:3B");
	tui.emit("\x1b[32;1u");

	const allowed = await p;
	assert.equal(allowed, false);
	assert.equal(tui.dockChildren.length, 0, "promptDock must clear after decision");
	assert.equal(tui.focused, tui.mainEditor, "focus must return to mainEditor");
	assert.equal(mgr.hasActiveOverlay(), false);
});

test("ask UI handler docks above the editor and ignores Kitty key release and Ctrl+C", async () => {
	const tuiLib = await loadTui();
	const { tui, mgr } = createDockTestHarness(tuiLib);
	const handler = createYoopAskUiHandler(mgr, tuiLib, tui, () => "zh-CN");

	const p = handler.runPick({
		question: "选一个开场方向？",
		options: [
			{ label: "雨夜入城", desc: "悬疑冷硬" },
			{ label: "闹市撞车", desc: "快节奏起手" },
		],
	});
	await new Promise((r) => setImmediate(r));
	assert.equal(tui.overlayCount, 0, "ask widget must dock instead of using centered showOverlay");
	assert.equal(tui.dockChildren.length, 1);
	assert.equal(mgr.hasActiveOverlay(), true);

	tui.emit("\x1b[1;1:3B");
	tui.emit("\x03");
	assert.equal(tui.dockChildren.length, 1);

	tui.emit("\x1b[1;1B");
	tui.emit("\x1b[1;1:3B");
	tui.emit("\x1b[32;1u");
	tui.emit("\r");

	const answer = await p;
	assert.equal(answer?.kind, "option");
	assert.equal(answer?.answer, "闹市撞车");
	assert.equal(tui.dockChildren.length, 0);
	assert.equal(tui.focused, tui.mainEditor);
	assert.equal(mgr.hasActiveOverlay(), false);
});

test("makeDockedCard produces exact target column widths with rounded borders", async () => {
	const tuiLib = await loadTui();
	const body = new tuiLib.Text("第一行中文内容\n第二行", 0, 0);
	const card = makeDockedCard(tuiLib, "允许执行", "", body, "↑↓ · Enter · Esc 拒绝");
	const lines = card.render(70);
	assert.ok(lines.length >= 4);
	for (const ln of lines) {
		assert.equal(tuiLib.visibleWidth(ln), 70);
	}
});
