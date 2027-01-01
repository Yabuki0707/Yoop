import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-wf-home-"));
const tmpProj = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-wf-proj-"));
process.env.YOOP_HOME = tmpHome;

const { findModelBySpec, resolveSubagentModel, resolveFallbackModel } = await import("../dist/core/model-slots.js");
const { buildCompactInstructions, formatContextUsage } = await import("../dist/core/compaction.js");
const { validateAndFormatSubagentFiles } = await import("../dist/core/subagent-brief.js");
const { composeSystemPrompt, ensureDefaultPromptFiles, listPromptModules } = await import("../dist/core/prompts.js");
const { retryLastTurn } = await import("../dist/agent/retry.js");
const { extractTranscriptMessages } = await import("../dist/agent/session-history.js");

const MODELS = [
	{ provider: "deepseek", id: "deepseek-v4-pro" },
	{ provider: "deepseek", id: "deepseek-flash" },
	{ provider: "lmstudio", id: "local-uncensored-9b" },
	{ provider: "minimax-cn", id: "MiniMax-M3" },
];

test("model-slots resolves explicit override, default subagent model, main model, and fallback model", () => {
	assert.deepEqual(findModelBySpec(MODELS, "lmstudio/local-uncensored-9b"), MODELS[2]);
	assert.deepEqual(findModelBySpec(MODELS, "MiniMax-M3"), MODELS[3]);
	assert.equal(findModelBySpec(MODELS, "nonexistent/model"), undefined);

	const settings = {
		subagentProvider: "deepseek",
		subagentModel: "deepseek-flash",
		fallbackProvider: "lmstudio",
		fallbackModel: "local-uncensored-9b",
	};

	// 1. Explicit requestedModel wins
	const r1 = resolveSubagentModel({
		requestedModel: "minimax-cn/MiniMax-M3",
		availableModels: MODELS,
		settings,
		mainModel: MODELS[0],
	});
	assert.deepEqual(r1.model, MODELS[3]);
	assert.equal(r1.warning, undefined);

	// 2. No requestedModel -> configured default subagent model
	const r2 = resolveSubagentModel({
		availableModels: MODELS,
		settings,
		mainModel: MODELS[0],
	});
	assert.deepEqual(r2.model, MODELS[1]);

	// 3. No default subagent model -> follows mainModel
	const r3 = resolveSubagentModel({
		availableModels: MODELS,
		settings: {},
		mainModel: MODELS[0],
	});
	assert.deepEqual(r3.model, MODELS[0]);

	// 4. Unknown requestedModel -> falls back with warning
	const r4 = resolveSubagentModel({
		requestedModel: "ghost/model",
		availableModels: MODELS,
		settings,
		mainModel: MODELS[0],
	});
	assert.deepEqual(r4.model, MODELS[1]);
	assert.ok(r4.warning && r4.warning.includes("ghost/model"));

	// Fallback model slot
	assert.deepEqual(resolveFallbackModel(MODELS, settings), MODELS[2]);
	assert.equal(resolveFallbackModel(MODELS, {}), undefined);
});

test("compaction formats context usage thresholds and builds narrative-preserving instructions", () => {
	assert.equal(formatContextUsage(undefined), null);
	assert.equal(formatContextUsage({ tokens: null, contextWindow: 128000, percent: null }), null);

	const low = formatContextUsage({ tokens: 42000, contextWindow: 128000, percent: 32.8 });
	assert.equal(low.level, "normal");
	assert.equal(low.text, "42k/128k 33%");

	const warn = formatContextUsage({ tokens: 90000, contextWindow: 128000, percent: 70.3 });
	assert.equal(warn.level, "warn");

	const danger = formatContextUsage({ tokens: 115000, contextWindow: 128000, percent: 89.8 });
	assert.equal(danger.level, "danger");

	const instr = buildCompactInstructions("务必保留密室铜钥匙的伏笔");
	assert.ok(instr.includes("伏笔"));
	assert.ok(instr.includes("务必保留密室铜钥匙的伏笔"));
});

test("retryLastTurn with fallbackModel temporarily switches and always restores main model", async () => {
	const mainModel = MODELS[0];
	const fallbackModel = MODELS[2];
	const setCalls = [];

	const failedEntries = [
		{ id: "u1", type: "message", message: { role: "user", content: [{ type: "text", text: "继续写" }] } },
		{ id: "a1", type: "message", message: { role: "assistant", stopReason: "error", content: [] } },
	];
	let projection = failedEntries.map((e) => e.message);
	const state = { messages: projection.slice() };
	const sessionOk = {
		model: mainModel,
		sessionManager: {
			getBranch: () => failedEntries,
			appendContextEdit() {
				projection = projection.slice(0, -1);
				return "edit-1";
			},
			buildSessionProjection: () => ({ entries: [], messages: projection.slice() }),
		},
		agent: {
			state,
			async continue() {
				assert.equal(this.currentModel, fallbackModel);
				assert.equal(state.messages.length, 1);
			},
		},
		get messages() {
			return state.messages;
		},
		async setModel(m) {
			setCalls.push(m.id);
			this.model = m;
			this.agent.currentModel = m;
		},
		async prompt() {},
	};
	const res = await retryLastTurn(sessionOk, { fallbackModel });
	assert.equal(res.ok, true);
	assert.deepEqual(setCalls, [fallbackModel.id, mainModel.id]);
	assert.equal(sessionOk.model, mainModel);

	// Failure case must STILL restore main model
	const setCallsErr = [];
	const errMessages = [{ role: "user", content: [{ type: "text", text: "继续写" }] }];
	const sessionErr = {
		model: mainModel,
		agent: { state: { messages: errMessages } },
		messages: errMessages,
		async setModel(m) {
			setCallsErr.push(m.id);
			this.model = m;
		},
		async prompt() {
			throw new Error("boom");
		},
	};
	await assert.rejects(() => retryLastTurn(sessionErr, { fallbackModel }), /boom/);
	assert.deepEqual(setCallsErr, [fallbackModel.id, mainModel.id]);
	assert.equal(sessionErr.model, mainModel);
});

test("validateAndFormatSubagentFiles enforces project boundary and builds mandatory-read brief", () => {
	const ok = validateAndFormatSubagentFiles(["设定.md", "chapters/ch1.md"], tmpProj);
	assert.equal(ok.ok, true);
	assert.deepEqual(ok.validFiles, ["设定.md", "chapters/ch1.md"]);
	assert.ok(ok.section.includes("设定.md"));
	assert.ok(ok.section.includes("chapters/ch1.md"));
	assert.ok(ok.section.includes("不要自行"));

	const bad = validateAndFormatSubagentFiles(["../outside.md"], tmpProj);
	assert.equal(bad.ok, false);
	assert.ok(bad.reason.includes("越界"));
});

test("extractTranscriptMessages extracts user, assistant text, and native thinking for session replay", () => {
	const out = extractTranscriptMessages([
		{ role: "user", content: "写第一章" },
		{ role: "assistant", content: [{ type: "thinking", thinking: "secret" }, { type: "text", text: "夜雨砸在瓦上。" }] },
		{ role: "toolResult", content: [{ type: "text", text: "ignored" }] },
		{ role: "assistant", stopReason: "error", content: [] },
		{ role: "user", content: [{ type: "text", text: "继续" }] },
	]);
	assert.deepEqual(out, [
		{ role: "user", text: "写第一章" },
		{ role: "assistant", text: "夜雨砸在瓦上。", thinking: "secret" },
		{ role: "user", text: "继续" },
	]);
});

test("seeds multi-draft-subagents module and composes it without leaking summary", () => {
	ensureDefaultPromptFiles();
	const mods = listPromptModules();
	assert.equal(mods.length, 11);
	const md = mods.find((m) => m.id === "multi-draft-subagents");
	assert.ok(md);
	assert.ok(md.summary.length > 0);
	const composed = composeSystemPrompt({
		mainPromptId: "concise-free",
		moduleIds: ["multi-draft-subagents"],
		projectRoot: tmpProj,
	});
	assert.ok(composed.includes("2") && composed.includes("4"));
	assert.ok(composed.includes("files"));
	assert.ok(!composed.includes(md.summary));
});

test.after(() => {
	fs.rmSync(tmpHome, { recursive: true, force: true });
	fs.rmSync(tmpProj, { recursive: true, force: true });
});
