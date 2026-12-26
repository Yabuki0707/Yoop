import test from "node:test";
import assert from "node:assert/strict";
import { loadTui } from "../dist/agent/pi-bridge.js";
import { OverlayManager } from "../dist/ui/overlays.js";

function createFakeTui(tuiLib) {
	const listeners = new Set();
	let focused = null;
	let overlayCount = 0;
	return {
		get focused() {
			return focused;
		},
		get overlayCount() {
			return overlayCount;
		},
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
}

function makeManager(tuiLib, tui) {
	return new OverlayManager({
		tuiLib,
		tui,
		terminal: { rows: 30, columns: 100 },
		mainEditor: { invalidate() {}, render: () => [] },
		isRunning: () => true,
		t: (k) => k,
		getExternalEditor: () => "notepad",
		appendNotice() {},
	});
}

const ITEMS = [
	{ value: "uuid-3", label: "#3  第三轮提问", description: "夜雨砸在瓦上" },
	{ value: "uuid-2", label: "#2  第二轮提问", description: "推门进院" },
	{ value: "uuid-1", label: "#1  第一轮提问", description: "开场设局" },
];

test("searchable selectMenu moves exactly 1 item per Down press+release (Kitty protocol)", async () => {
	const tuiLib = await loadTui();
	const tui = createFakeTui(tuiLib);
	const mgr = makeManager(tuiLib, tui);

	const promise = mgr.selectMenu("故事分支", ITEMS, { searchable: true });
	// Single physical Down keypress: press followed by Kitty release
	tui.emit("\x1b[1;1B");
	tui.emit("\x1b[1;1:3B");
	// Confirm selection with Enter
	tui.emit("\r");

	const picked = await promise;
	assert.equal(picked, "uuid-2", "1 Down press+release must move from index 0 to index 1, not index 2");
	assert.equal(tui.overlayCount, 0);
});

test("searchable selectMenu exits cleanly on Esc even when focus was lost", async () => {
	const tuiLib = await loadTui();
	const tui = createFakeTui(tuiLib);
	const mgr = makeManager(tuiLib, tui);

	const promise = mgr.selectMenu("故事分支", ITEMS, { searchable: true });
	// Simulate focus shifting off searchInput/selectList
	tui.setFocus(null);
	tui.emit("\x1b");
	tui.emit("\x1b[27;1:3u");

	const picked = await promise;
	assert.equal(picked, null);
	assert.equal(tui.overlayCount, 0);
});

test("searchable selectMenu filters by label/description substring instead of UUID value prefix", async () => {
	const tuiLib = await loadTui();
	const tui = createFakeTui(tuiLib);
	const mgr = makeManager(tuiLib, tui);

	const promise = mgr.selectMenu("故事分支", ITEMS, { searchable: true });
	tui.emit("第二");
	await new Promise((r) => setTimeout(r, 20));
	tui.emit("\r");

	const picked = await promise;
	assert.equal(picked, "uuid-2");
});

test("selectMenu ignores Ctrl+C and still closes on Esc", async () => {
	const tuiLib = await loadTui();
	const tui = createFakeTui(tuiLib);
	const mgr = makeManager(tuiLib, tui);

	const promise = mgr.selectMenu("故事分支", ITEMS, { searchable: true });
	tui.emit("\x03");
	assert.equal(tui.overlayCount, 1, "Ctrl+C must not close or act inside selectMenu");

	tui.emit("\x1b");
	const picked = await promise;
	assert.equal(picked, null);
	assert.equal(tui.overlayCount, 0);
});

test("searchable selectMenu does not reset selection on unrelated mouse/focus events", async () => {
	const tuiLib = await loadTui();
	const tui = createFakeTui(tuiLib);
	const mgr = makeManager(tuiLib, tui);

	const promise = mgr.selectMenu("故事分支", ITEMS, { searchable: true });
	tui.emit("\x1b[B");
	// Focus-in escape sequence should not reset selection index back to 0
	tui.emit("\x1b[I");
	await new Promise((r) => setTimeout(r, 20));
	tui.emit("\r");

	const picked = await promise;
	assert.equal(picked, "uuid-2");
});

test("selectMenu supports Space (legacy and Kitty CSI-u) for confirm and onKey toggle incl. searchable", async () => {
	const tuiLib = await loadTui();
	const tui = createFakeTui(tuiLib);
	const mgr = makeManager(tuiLib, tui);

	// Plain menu: Kitty Space confirms current item
	const p1 = mgr.selectMenu("普通菜单", ITEMS);
	tui.emit("\x1b[1;1B");
	tui.emit("\x1b[1;1:3B");
	tui.emit("\x1b[32;1u");
	assert.equal(await p1, "uuid-2");

	// Searchable menu with onKey: Kitty Space toggles when search input is empty
	const p2 = mgr.selectMenu("技能", ITEMS, {
		searchable: true,
		onKey: (data, list) => {
			if (tuiLib.matchesKey(data, tuiLib.Key.space)) {
				const sel = list.getSelectedItem();
				return sel ? { finish: `toggle:${sel.value}` } : { consume: true };
			}
			return undefined;
		},
	});
	tui.emit("\x1b[32;1u");
	assert.equal(await p2, "toggle:uuid-3");
});
