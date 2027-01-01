import test from "node:test";
import assert from "node:assert/strict";

const {
	parseThinkCleanArgs,
	findUncleanedThinkingTurns,
	isFieldNameReasoningSignature,
	rewriteAssistantContentWithCleanedThinking,
	buildThinkingCleanPrompt,
	extractCleanedSummaryText,
} = await import("../dist/core/thinking-clean.js");
const { runThinkingClean } = await import("../dist/agent/thinking-clean.js");
const uncleanedCount = (session) => findUncleanedThinkingTurns(session.sessionManager.getBranch()).length;

function makeSessionFixture(entries, initialLeaf = null) {
	const list = [...entries];
	const edits = [];
	const customEntries = [];
	let replacedMessages = null;
	let leafId = initialLeaf ?? (list.length ? list[list.length - 1].id : null);

	const byId = new Map(list.map((e) => [e.id, e]));
	const computeMessages = () => {
		const editMap = new Map();
		for (const e of list) {
			if (e.type === "context_edit") editMap.set(e.targetId, e.replacement);
		}
		const out = [];
		for (const e of list) {
			if (e.type !== "message") continue;
			if (editMap.has(e.id)) {
				const rep = editMap.get(e.id);
				if (rep === null) continue;
				out.push({ ...e.message, content: rep.content });
			} else {
				out.push(e.message);
			}
		}
		return out;
	};

	const sessionManager = {
		getBranch: () => [...list],
		appendContextEdit: (targetId, replacement) => {
			edits.push({ targetId, replacement });
			const entry = { type: "context_edit", id: `edit-${edits.length}`, parentId: leafId, targetId, replacement };
			list.push(entry);
			byId.set(entry.id, entry);
			leafId = entry.id;
			return entry.id;
		},
		appendCustomEntry: (customType, data) => {
			customEntries.push({ customType, data });
			const entry = { type: "custom", id: `cust-${customEntries.length}`, parentId: leafId, customType, data };
			list.push(entry);
			byId.set(entry.id, entry);
			leafId = entry.id;
			return entry.id;
		},
		buildSessionProjection: () => ({
			entries: [],
			messages: computeMessages(),
			thinkingLevel: "medium",
			model: null,
		}),
	};

	const stateObj = { messages: [] };
	const session = {
		model: { provider: "deepseek", id: "deepseek-reasoner", api: "openai-completions" },
		sessionManager,
		agent: { state: stateObj },
	};

	return {
		session,
		edits,
		customEntries,
		getReplacedMessages: () => stateObj.messages,
		list,
	};
}

test("parseThinkCleanArgs parses default, count, --strip, combined, and rejects invalid args", () => {
	assert.deepEqual(parseThinkCleanArgs(""), { ok: true, strip: false, limitTurns: null });
	assert.deepEqual(parseThinkCleanArgs("3"), { ok: true, strip: false, limitTurns: 3 });
	assert.deepEqual(parseThinkCleanArgs("--strip"), { ok: true, strip: true, limitTurns: null });
	assert.deepEqual(parseThinkCleanArgs("2 --strip"), { ok: true, strip: true, limitTurns: 2 });
	assert.deepEqual(parseThinkCleanArgs("--strip 4"), { ok: true, strip: true, limitTurns: 4 });
	assert.equal(parseThinkCleanArgs("0").ok, false);
	assert.equal(parseThinkCleanArgs("-2").ok, false);
	assert.equal(parseThinkCleanArgs("abc").ok, false);
	assert.equal(parseThinkCleanArgs("2 3").ok, false);
});

test("isFieldNameReasoningSignature distinguishes OpenAI-compat field names from opaque signatures", () => {
	assert.equal(isFieldNameReasoningSignature("reasoning_content"), true);
	assert.equal(isFieldNameReasoningSignature("reasoning"), true);
	assert.equal(isFieldNameReasoningSignature("reasoning_text"), true);
	assert.equal(isFieldNameReasoningSignature("EuwBCkYIBRgCKkA..."), false);
	assert.equal(isFieldNameReasoningSignature('{"id":"rs_123","type":"reasoning"}'), false);
	assert.equal(isFieldNameReasoningSignature(""), false);
	assert.equal(isFieldNameReasoningSignature(undefined), false);
});

test("findUncleanedThinkingTurns groups by user turn, honors compaction boundary, and skips cleaned/redacted", () => {
	const entries = [
		{ id: "u0", type: "message", message: { role: "user", content: [{ type: "text", text: "旧问题" }] } },
		{ id: "a0", type: "message", message: { role: "assistant", content: [{ type: "thinking", thinking: "压缩前的思考" }, { type: "text", text: "旧答" }] } },
		{ id: "cmp1", type: "compaction", firstKeptEntryId: "u1", summary: "摘要" },
		{ id: "u1", type: "message", message: { role: "user", content: [{ type: "text", text: "第一轮" }] } },
		{ id: "a1a", type: "message", message: { role: "assistant", content: [{ type: "thinking", thinking: "第一轮步骤1思考", thinkingSignature: "reasoning_content" }, { type: "toolCall", id: "t1", name: "read", arguments: {} }] } },
		{ id: "a1b", type: "message", message: { role: "assistant", content: [{ type: "thinking", thinking: "第一轮步骤2思考", thinkingSignature: "reasoning_content" }, { type: "text", text: "第一章正文" }] } },
		{ id: "u2", type: "message", message: { role: "user", content: [{ type: "text", text: "第二轮(已洗)" }] } },
		{ id: "a2", type: "message", message: { role: "assistant", content: [{ type: "thinking", thinking: "已洗过的摘要", thinkingSignature: "reasoning_content" }, { type: "text", text: "第二章正文" }] } },
		{ id: "c1", type: "custom", customType: "yoop_think_clean", data: { entryIds: ["a2"], mode: "summary" } },
		{ id: "u3", type: "message", message: { role: "user", content: [{ type: "text", text: "第三轮(仅有加密)" }] } },
		{ id: "a3", type: "message", message: { role: "assistant", content: [{ type: "thinking", thinking: "[Reasoning redacted]", thinkingSignature: "opaque", redacted: true }, { type: "text", text: "回复" }] } },
		{ id: "u4", type: "message", message: { role: "user", content: [{ type: "text", text: "第四轮(未洗)" }] } },
		{ id: "a4", type: "message", message: { role: "assistant", content: [{ type: "thinking", thinking: "第四轮杂乱思考", thinkingSignature: "reasoning_content" }, { type: "text", text: "第三章正文" }] } },
	];

	const allTurns = findUncleanedThinkingTurns(entries);
	assert.equal(allTurns.length, 2, "only turn 1 and turn 4 have uncleaned thinking after compaction");
	assert.deepEqual(allTurns[0].entries.map((e) => e.id), ["a1a", "a1b"]);
	assert.deepEqual(allTurns[1].entries.map((e) => e.id), ["a4"]);

	const lastOne = findUncleanedThinkingTurns(entries, { limitTurns: 1 });
	assert.equal(lastOne.length, 1);
	assert.deepEqual(lastOne[0].entries.map((e) => e.id), ["a4"]);
});

test("rewriteAssistantContentWithCleanedThinking preserves field-name sig, strips crypto sig, and handles --strip", () => {
	const deepseekContent = [
		{ type: "thinking", thinking: "等等不对再想想", thinkingSignature: "reasoning_content" },
		{ type: "text", text: "正文不动" },
	];
	const cleanedDs = rewriteAssistantContentWithCleanedThinking(deepseekContent, { mode: "summary", summary: "定稿：开场切入雨夜" });
	assert.deepEqual(cleanedDs, {
		omit: false,
		strippedCryptoSignatures: 0,
		content: [
			{ type: "thinking", thinking: "定稿：开场切入雨夜", thinkingSignature: "reasoning_content" },
			{ type: "text", text: "正文不动" },
		],
	});

	const claudeContent = [
		{ type: "thinking", thinking: "cryptic draft", thinkingSignature: "EuwBCkYIBRgCKkA_signed" },
		{ type: "thinking", thinking: "[redacted]", thinkingSignature: "secret", redacted: true },
		{ type: "text", text: "Chapter prose" },
	];
	const cleanedClaude = rewriteAssistantContentWithCleanedThinking(claudeContent, { mode: "summary", summary: "Clean memo" });
	assert.equal(cleanedClaude.omit, false);
	assert.equal(cleanedClaude.strippedCryptoSignatures, 1);
	assert.equal(cleanedClaude.content[0].thinking, "Clean memo");
	assert.equal("thinkingSignature" in cleanedClaude.content[0], false, "crypto signature must be stripped");
	assert.equal(cleanedClaude.content[1].redacted, true, "redacted block must stay intact");
	assert.equal(cleanedClaude.content[2].text, "Chapter prose");

	const stripped = rewriteAssistantContentWithCleanedThinking(deepseekContent, { mode: "strip" });
	assert.deepEqual(stripped, {
		omit: false,
		strippedCryptoSignatures: 0,
		content: [{ type: "text", text: "正文不动" }],
	});

	const thoughtOnly = [{ type: "thinking", thinking: "only thinking", thinkingSignature: "reasoning_content" }];
	assert.deepEqual(rewriteAssistantContentWithCleanedThinking(thoughtOnly, { mode: "strip" }), {
		omit: true,
		strippedCryptoSignatures: 0,
		content: [],
	});
});

test("buildThinkingCleanPrompt enforces target language only when cot-language module is enabled and forbids dialogue voice", () => {
	const withLang = buildThinkingCleanPrompt({ rawThinking: "messy thought", cotLanguagePromptName: "日本語" });
	assert.ok(withLang.userPrompt.includes("<raw_thinking>\nmessy thought\n</raw_thinking>"));
	assert.ok(withLang.systemPrompt.includes("日本語"));
	assert.ok(withLang.systemPrompt.includes("内部思维链槽位"));
	assert.ok(withLang.systemPrompt.includes("严禁任何对话口吻"));

	const withoutLang = buildThinkingCleanPrompt({ rawThinking: "messy thought", cotLanguagePromptName: null });
	assert.ok(withoutLang.systemPrompt.includes("不要翻译") || withoutLang.systemPrompt.includes("保持"));
	assert.ok(!withoutLang.systemPrompt.includes("日本語"));
});

test("runThinkingClean uses main model, commits atomically, updates uncleaned count, and supports abort", async () => {
	const entries = [
		{ id: "u1", type: "message", message: { role: "user", content: [{ type: "text", text: "写第一章" }] } },
		{ id: "a1", type: "message", message: { role: "assistant", content: [{ type: "thinking", thinking: "杂乱草稿一等等再想想", thinkingSignature: "reasoning_content" }, { type: "text", text: "第一章" }] } },
		{ id: "u2", type: "message", message: { role: "user", content: [{ type: "text", text: "写第二章" }] } },
		{ id: "a2", type: "message", message: { role: "assistant", content: [{ type: "thinking", thinking: "杂乱草稿二等等再想想", thinkingSignature: "reasoning_content" }, { type: "text", text: "第二章" }] } },
	];

	const fixture = makeSessionFixture(entries);
	const seenModels = [];
	const mockRuntime = {
		completeSimple: async (model, context) => {
			seenModels.push(model.id);
			const text = context.messages[0].content[0].text;
			return { content: [{ type: "text", text: text.includes("一") ? "构思一：雨夜开场" : "构思二：暗线推进" }] };
		},
	};

	assert.equal(uncleanedCount(fixture.session), 2);
	const progress = [];
	const res1 = await runThinkingClean({
		session: fixture.session,
		modelRuntime: mockRuntime,
		strip: false,
		limitTurns: 1,
		cotLanguagePromptName: "简体中文",
		onProgress: (done, total) => progress.push([done, total]),
	});

	assert.equal(res1.ok, true);
	assert.equal(res1.cleanedTurns, 1);
	assert.equal(res1.cleanedEntries, 1);
	assert.deepEqual(seenModels, ["deepseek-reasoner"]);
	assert.deepEqual(progress, [[1, 1]]);
	assert.equal(uncleanedCount(fixture.session), 1);
	assert.equal(fixture.edits.length, 1);
	assert.equal(fixture.edits[0].targetId, "a2");
	assert.equal(fixture.edits[0].replacement.content[0].thinking, "构思二：暗线推进");
	assert.equal(fixture.edits[0].replacement.content[0].thinkingSignature, "reasoning_content");
	assert.equal(fixture.edits[0].replacement.content[1].text, "第二章");
	assert.ok(Array.isArray(fixture.getReplacedMessages()));

	// Aborting mid-clean must commit ZERO edits
	const ac = new AbortController();
	const fixtureAbort = makeSessionFixture(entries);
	const resAbort = await runThinkingClean({
		session: fixtureAbort.session,
		modelRuntime: {
			completeSimple: async () => {
				ac.abort();
				throw new Error("aborted");
			},
		},
		strip: false,
		limitTurns: null,
		cotLanguagePromptName: null,
		signal: ac.signal,
	});
	assert.equal(resAbort.ok, false);
	assert.equal(resAbort.aborted, true);
	assert.equal(fixtureAbort.edits.length, 0);
	assert.equal(fixtureAbort.customEntries.length, 0);

	// --strip clears remaining uncleaned entry with zero LLM calls
	let llmCalled = false;
	const resStrip = await runThinkingClean({
		session: fixture.session,
		modelRuntime: {
			completeSimple: async () => {
				llmCalled = true;
				return { content: [] };
			},
		},
		strip: true,
		limitTurns: null,
		cotLanguagePromptName: null,
	});
	assert.equal(resStrip.ok, true);
	assert.equal(llmCalled, false);
	assert.equal(resStrip.cleanedTurns, 1);
	assert.equal(uncleanedCount(fixture.session), 0);
	assert.equal(fixture.edits[1].targetId, "a1");
	assert.deepEqual(fixture.edits[1].replacement.content, [{ type: "text", text: "第一章" }]);
});

test("extractCleanedSummaryText strips thinking blocks and wrapper tags from summarizer output", () => {
	assert.equal(
		extractCleanedSummaryText({
			content: [
				{ type: "thinking", thinking: "ignored" },
				{ type: "text", text: "<summary>定稿：压低气氛，只留对话。</summary>" },
			],
		}),
		"定稿：压低气氛，只留对话。",
	);
});
