import assert from "node:assert/strict";
import test from "node:test";
import { formatCompactionFailure } from "../dist/core/compaction.js";
import { t } from "../dist/core/i18n.js";
import { executeCompactAction } from "../dist/ui/session-actions.js";
import { SessionStreamController } from "../dist/ui/session-events.js";

const zhT = (key, vars) => t("zh-CN", key, vars);

test("formatCompactionFailure maps Pi compaction errors to concise Chinese notices", () => {
	assert.deepEqual(
		formatCompactionFailure("Compaction failed: Nothing to compact (session too small)"),
		{ message: "当前会话内容太少，无需压缩", level: "info" },
	);
	assert.deepEqual(
		formatCompactionFailure("Already compacted"),
		{ message: "当前会话刚压缩过，无需重复压缩", level: "info" },
	);
	assert.deepEqual(
		formatCompactionFailure("Compaction cancelled"),
		{ message: "已取消上下文压缩", level: "warn" },
	);
	assert.deepEqual(
		formatCompactionFailure("Auto-compaction failed: Request timed out"),
		{ message: "上下文压缩失败：Request timed out", level: "warn" },
	);
});

test("executeCompactAction catches compaction errors without propagating to runBusy error card", async () => {
	const notices = [];
	let escapedError = null;
	const session = {
		async compact() {
			throw new Error("Nothing to compact (session too small)");
		},
	};

	await executeCompactAction({
		session,
		extra: "",
		t: zhT,
		setStatusText() {},
		appendNotice(msg, level) {
			notices.push({ msg, level });
		},
		async runBusy(task) {
			try {
				await task();
			} catch (err) {
				escapedError = err;
			}
		},
	});

	assert.equal(escapedError, null);
	assert.deepEqual(notices, [{ msg: "当前会话内容太少，无需压缩", level: "info" }]);
});

test("executeCompactAction still reports successful compaction summary", async () => {
	const notices = [];
	const session = {
		async compact() {
			return { summary: "已保留主角设定与\n校园冲突", tokensBefore: 42000 };
		},
	};

	await executeCompactAction({
		session,
		extra: "",
		t: zhT,
		setStatusText() {},
		appendNotice(msg, level) {
			notices.push({ msg, level });
		},
		async runBusy(task) {
			await task();
		},
	});

	assert.equal(notices.length, 1);
	assert.equal(notices[0].level, "ok");
	assert.match(notices[0].msg, /42000 tokens/);
	assert.match(notices[0].msg, /已保留主角设定与 校园冲突/);
});

test("SessionStreamController skips duplicate manual compaction_end error and formats auto compaction error", () => {
	const notices = [];
	const controller = new SessionStreamController(
		{},
		{ requestRender() {} },
		{ addChild() {} },
		{ startTool() {}, finishTool() {} },
		zhT,
		() => {},
		(msg, level) => notices.push({ msg, level }),
	);

	controller.handleEvent({
		type: "compaction_end",
		reason: "manual",
		errorMessage: "Compaction failed: Nothing to compact (session too small)",
	});
	assert.equal(notices.length, 0);

	controller.handleEvent({
		type: "compaction_end",
		reason: "threshold",
		errorMessage: "Auto-compaction failed: network reset",
	});
	assert.deepEqual(notices, [{ msg: "上下文压缩失败：network reset", level: "warn" }]);
});
