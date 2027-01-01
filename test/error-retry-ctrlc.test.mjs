import test from "node:test";
import assert from "node:assert/strict";

const { bindAppShortcuts } = await import("../dist/ui/ctrl-c.js");
const { classifyProviderError, SessionStreamController } = await import("../dist/ui/session-events.js");
const { retryLastTurn } = await import("../dist/agent/retry.js");
const { t } = await import("../dist/core/i18n.js");
const zhT = (key, vars) => t("zh-CN", key, vars);

function makeFakeTui() {
	const added = [];
	const transcript = {
		children: added,
		addChild(c) { added.push(c); },
		clear() { added.length = 0; },
		invalidate() {},
		render() { return []; },
	};
	class MockBox {
		constructor() { this.children = []; }
		addChild(c) { this.children.push(c); }
		clear() { this.children.length = 0; }
		setBgFn() {}
		invalidate() {}
		render() { return this.children.flatMap((c) => c.render(80)); }
	}
	class MockText {
		constructor(text) { this.text = text; }
		invalidate() {}
		render() { return this.text.split("\n"); }
	}
	class MockSpacer {
		invalidate() {}
		render() { return [""]; }
	}
	class MockMarkdown {
		constructor(text) { this.text = text; }
		setText(text) { this.text = text; }
		invalidate() {}
		render() { return this.text.split("\n"); }
	}
	const tuiLib = { Box: MockBox, Text: MockText, Spacer: MockSpacer, Markdown: MockMarkdown };
	const tui = { requestRender() {} };
	const toolCards = { startTool() {}, finishTool() {} };
	return { added, transcript, tuiLib, tui, toolCards };
}

test("bindAppShortcuts ignores Ctrl+C completely; Esc aborts when busy and Ctrl+Q quits", () => {
	let listener = null;
	let aborts = 0;
	let quits = 0;
	let busy = true;
	const tuiLib = {
		Key: { escape: "\x1b", ctrl: (k) => (k === "c" ? "\x03" : k === "q" ? "\x11" : k === "d" ? "\x04" : "\x0f") },
		matchesKey: (data, key) => data === key,
	};
	const tui = { addInputListener: (fn) => { listener = fn; return () => {}; } };
	bindAppShortcuts(tuiLib, tui, {
		hasActiveOverlay: () => false,
		isBusy: () => busy,
		hasRunningSubagents: () => false,
		getEditor: () => ({ getText: () => "" }),
		onAbort: () => { aborts++; },
		onToggleTools: () => {},
		onQuit: () => { quits++; },
	});

	// Ctrl+C must NEVER consume, abort, or quit in any state
	assert.equal(listener("\x03"), undefined);
	assert.equal(aborts, 0);
	assert.equal(quits, 0);
	busy = false;
	assert.equal(listener("\x03"), undefined);
	assert.equal(aborts, 0);
	assert.equal(quits, 0);

	// Esc aborts when busy, Ctrl+Q quits
	busy = true;
	assert.deepEqual(listener("\x1b"), { consume: true });
	assert.equal(aborts, 1);
	assert.deepEqual(listener("\x11"), { consume: true });
	assert.equal(quits, 1);
});

test("classifyProviderError detects content filter, auth, rate limit, and network errors", () => {
	const sens = classifyProviderError("Output data may contain inappropriate content / data_inspection_failed", zhT);
	assert.ok(sens && sens.includes("敏感词"));

	const auth = classifyProviderError("401 Unauthorized: invalid_api_key", zhT);
	assert.ok(auth && auth.includes("鉴权"));

	const rate = classifyProviderError("429 Too Many Requests: insufficient_balance 1113", zhT);
	assert.ok(rate && rate.includes("限流"));

	const net = classifyProviderError("fetch failed: ECONNREFUSED 127.0.0.1:11434", zhT);
	assert.ok(net && net.includes("网络"));

	assert.equal(classifyProviderError("some completely unknown error", zhT), null);
});

test("SessionStreamController defers error card until auto-retry outcome is final", () => {
	const { added, transcript, tuiLib, tui, toolCards } = makeFakeTui();
	const statuses = [];
	const notices = [];
	const errors = [];
	const ctrl = new SessionStreamController(
		tuiLib,
		tui,
		transcript,
		toolCards,
		zhT,
		(s) => statuses.push(s),
		(msg, level) => notices.push([level, msg]),
		(err) => errors.push(err),
	);

	// Normal message_end must NOT show error card
	ctrl.handleEvent({ type: "message_end", message: { role: "assistant", stopReason: "stop" } });
	assert.equal(errors.length, 0);
	assert.equal(added.length, 0);

	// Retryable failure: message_end(error) is only stashed while Pi may auto-retry
	ctrl.handleEvent({ type: "message_end", message: { role: "assistant", stopReason: "error", errorMessage: "429 rate limit" } });
	assert.equal(added.length, 0, "error card must wait for the retry outcome");
	assert.equal(errors.length, 0);
	ctrl.handleEvent({ type: "agent_end", willRetry: true });
	assert.equal(added.length, 0);

	// auto_retry_start updates status and emits notice
	ctrl.handleEvent({
		type: "auto_retry_start",
		attempt: 1,
		maxAttempts: 3,
		delayMs: 2000,
		errorMessage: "429 rate limit",
	});
	assert.ok(statuses.at(-1).includes("1/3"));
	assert.ok(notices.at(-1)[1].includes("1/3"));

	// Retry succeeds: no permanent error card must remain
	ctrl.handleEvent({ type: "message_end", message: { role: "assistant", stopReason: "stop" } });
	ctrl.handleEvent({ type: "auto_retry_end", success: true, attempt: 1 });
	assert.equal(added.length, 0, "successful retry must not leave an error card");
	assert.equal(errors.length, 0);

	// Non-retryable failure: message_end(error) + agent_end(willRetry:false) renders card exactly once
	ctrl.handleEvent({
		type: "message_end",
		message: { role: "assistant", stopReason: "error", errorMessage: "data_inspection_failed: sensitive content" },
	});
	assert.equal(added.length, 0);
	ctrl.handleEvent({ type: "agent_end", willRetry: false });
	assert.equal(errors.length, 1);
	const rendered = added.flatMap((c) => c.render(80)).join("\n");
	assert.ok(rendered.includes("模型请求失败"));
	assert.ok(rendered.includes("data_inspection_failed"));
	assert.ok(rendered.includes("敏感词"));
	assert.ok(rendered.includes("/retry"));
	assert.ok(rendered.includes("/model"));

	// Retries exhausted: final failed attempt renders one card; auto_retry_end only adds notice
	const cardsBeforeExhausted = added.length;
	ctrl.handleEvent({ type: "message_end", message: { role: "assistant", stopReason: "error", errorMessage: "502 bad gateway" } });
	ctrl.handleEvent({ type: "agent_end", willRetry: true });
	ctrl.handleEvent({ type: "auto_retry_start", attempt: 1, maxAttempts: 1, delayMs: 1000, errorMessage: "502 bad gateway" });
	ctrl.handleEvent({ type: "message_end", message: { role: "assistant", stopReason: "error", errorMessage: "502 bad gateway" } });
	ctrl.handleEvent({ type: "agent_end", willRetry: false });
	assert.equal(errors.length, 2);
	const cardsAfterFinal = added.length;
	assert.ok(cardsAfterFinal > cardsBeforeExhausted);
	ctrl.handleEvent({ type: "auto_retry_end", success: false, attempt: 1, finalError: "502 bad gateway" });
	assert.equal(statuses.at(-1), "");
	assert.ok(notices.at(-1)[1].includes("/retry"));
	assert.equal(added.length, cardsAfterFinal, "auto_retry_end must not duplicate the error card");
});

test("retryLastTurn omits trailing failed assistant via session context edit, or reprompts the session's own last user message", async () => {
	const makeSession = ({ failed = "error", messages } = {}) => {
		const entries = [
			{ id: "u1", type: "message", message: { role: "user", content: [{ type: "text", text: "请继续" }] } },
			...(failed ? [{ id: "a1", type: "message", message: { role: "assistant", stopReason: failed, content: [] } }] : []),
		];
		const edits = [];
		let projection = messages ?? entries.map((e) => e.message);
		const state = { messages: projection.slice() };
		const continued = [];
		const prompted = [];
		const session = {
			sessionManager: {
				getBranch: () => entries,
				appendContextEdit(targetId, replacement) {
					edits.push({ targetId, replacement });
					projection = projection.slice(0, projection.length - 1);
					return `edit-${edits.length}`;
				},
				buildSessionProjection: () => ({ entries: [], messages: projection.slice() }),
			},
			agent: {
				state,
				async continue() {
					continued.push(state.messages.map((m) => m.role));
				},
			},
			get messages() {
				return state.messages;
			},
			async prompt(text) {
				prompted.push(text);
			},
		};
		return { session, edits, continued, prompted };
	};

	// Case 1: trailing error assistant message -> omit via appendContextEdit, refresh state, continue
	const c1 = makeSession({ failed: "error" });
	const r1 = await retryLastTurn(c1.session);
	assert.equal(r1.ok, true);
	assert.equal(r1.mode, "continue");
	assert.deepEqual(c1.edits, [{ targetId: "a1", replacement: null }]);
	assert.deepEqual(c1.continued, [["user"]]);
	assert.deepEqual(c1.prompted, []);

	// Case 2: trailing aborted assistant message behaves the same
	const c2 = makeSession({ failed: "aborted" });
	const r2 = await retryLastTurn(c2.session);
	assert.equal(r2.ok, true);
	assert.equal(r2.mode, "continue");
	assert.deepEqual(c2.edits, [{ targetId: "a1", replacement: null }]);
	assert.deepEqual(c2.continued, [["user"]]);

	// Case 3: no failed tail -> re-prompt the last user message from the session itself
	const c3 = makeSession({ failed: null });
	const r3 = await retryLastTurn(c3.session);
	assert.equal(r3.ok, true);
	assert.equal(r3.mode, "reprompt");
	assert.deepEqual(c3.prompted, ["请继续"]);

	// Case 4: empty session (e.g. after /new) has nothing to retry — no stale prompt from another session
	const c4 = makeSession({ failed: null, messages: [] });
	const r4 = await retryLastTurn(c4.session);
	assert.equal(r4.ok, false);
	assert.equal(r4.reason, "无可重试的请求");
	assert.deepEqual(c4.prompted, []);

	// Case 5: session without any user message has nothing to retry
	const c5 = makeSession({ failed: null, messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: "hi" }] }] });
	const r5 = await retryLastTurn(c5.session);
	assert.equal(r5.ok, false);
});
