import test from "node:test";
import assert from "node:assert/strict";

const { bindAppShortcuts } = await import("../dist/ui/ctrl-c.js");
const { classifyProviderError, SessionStreamController } = await import("../dist/ui/session-events.js");
const { retryLastTurn } = await import("../dist/agent/retry.js");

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
	const sens = classifyProviderError("Output data may contain inappropriate content / data_inspection_failed");
	assert.ok(sens && sens.includes("敏感词"));

	const auth = classifyProviderError("401 Unauthorized: invalid_api_key");
	assert.ok(auth && auth.includes("鉴权"));

	const rate = classifyProviderError("429 Too Many Requests: insufficient_balance 1113");
	assert.ok(rate && rate.includes("限流"));

	const net = classifyProviderError("fetch failed: ECONNREFUSED 127.0.0.1:11434");
	assert.ok(net && net.includes("网络"));

	assert.equal(classifyProviderError("some completely unknown error"), null);
});

test("SessionStreamController renders explicit error card on assistant error and reports auto_retry events", () => {
	const { added, transcript, tuiLib, tui, toolCards } = makeFakeTui();
	const statuses = [];
	const notices = [];
	const errors = [];
	const ctrl = new SessionStreamController(
		tuiLib,
		tui,
		transcript,
		toolCards,
		(k) => k,
		(s) => statuses.push(s),
		(msg, level) => notices.push([level, msg]),
		(err) => errors.push(err),
	);

	// Normal message_end must NOT show error card
	ctrl.handleEvent({ type: "message_end", message: { role: "assistant", stopReason: "stop" } });
	assert.equal(errors.length, 0);
	assert.equal(added.length, 0);

	// Error message_end MUST render visible card with raw error, hint, and /retry
	ctrl.handleEvent({
		type: "message_end",
		message: { role: "assistant", stopReason: "error", errorMessage: "data_inspection_failed: sensitive content" },
	});
	assert.equal(errors.length, 1);
	const rendered = added.flatMap((c) => c.render(80)).join("\n");
	assert.ok(rendered.includes("模型请求失败"));
	assert.ok(rendered.includes("data_inspection_failed"));
	assert.ok(rendered.includes("敏感词"));
	assert.ok(rendered.includes("/retry"));
	assert.ok(rendered.includes("/model"));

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

	// auto_retry_end failure emits concise notice
	ctrl.handleEvent({ type: "auto_retry_end", success: false, attempt: 3, finalError: "429 rate limit" });
	assert.equal(statuses.at(-1), "");
	assert.ok(notices.at(-1)[1].includes("/retry"));
});

test("retryLastTurn trims trailing error/aborted assistant messages and calls continue, or falls back to prompt", async () => {
	// Case 1: trailing error assistant message -> replaceMessages + continue (no duplicate user message)
	let replaced = null;
	let continued = false;
	let prompted = null;
	const s1 = {
		agent: {
			state: {
				messages: [
					{ role: "user" },
					{ role: "assistant", stopReason: "error" },
				],
			},
			replaceMessages(m) { replaced = m; },
			async continue() { continued = true; },
		},
		async prompt(text) { prompted = text; },
	};
	const r1 = await retryLastTurn(s1, "再试一次");
	assert.equal(r1.ok, true);
	assert.equal(r1.mode, "continue");
	assert.equal(replaced.length, 1);
	assert.equal(replaced[0].role, "user");
	assert.equal(continued, true);
	assert.equal(prompted, null);

	// Case 2: trailing aborted assistant message
	let replaced2 = null;
	const s2 = {
		agent: {
			state: {
				messages: [
					{ role: "user" },
					{ role: "assistant", stopReason: "aborted" },
				],
			},
			replaceMessages(m) { replaced2 = m; },
			async continue() {},
		},
		async prompt() {},
	};
	const r2 = await retryLastTurn(s2, "hello");
	assert.equal(r2.ok, true);
	assert.equal(r2.mode, "continue");
	assert.equal(replaced2.length, 1);

	// Case 3: no failed assistant tail -> falls back to session.prompt(lastUserPrompt)
	let prompted3 = null;
	const s3 = {
		agent: { state: { messages: [] } },
		async prompt(text) { prompted3 = text; },
	};
	const r3 = await retryLastTurn(s3, "上一条请求");
	assert.equal(r3.ok, true);
	assert.equal(r3.mode, "reprompt");
	assert.equal(prompted3, "上一条请求");

	// Case 4: nothing to retry
	const r4 = await retryLastTurn(s3, null);
	assert.equal(r4.ok, false);
});
