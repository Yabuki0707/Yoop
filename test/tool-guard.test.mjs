import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-guard-home-"));
const tmpProj = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-guard-proj-"));
process.env.YOOP_HOME = tmpHome;

const { FileFingerprintStore } = await import("../dist/core/fingerprint.js");
const { ensureDefaultPromptFiles } = await import("../dist/core/prompts.js");
const { evaluateToolCallGuard, evaluateToolResultGuard } = await import("../dist/agent/tool-guard.js");

ensureDefaultPromptFiles();

function makeCtx(overrides = {}) {
	return {
		projectRoot: tmpProj,
		buildSystemPrompt: () => "sys",
		getPermissionState: () => ({ tier: "ask" }),
		getPromptState: () => ({
			mainPromptId: "concise-free",
			moduleIds: [],
			moduleOptions: {},
			defaultCotLanguage: "zh-CN",
			themeText: "",
		}),
		fingerprintStore: new FileFingerprintStore(),
		onConfirmWrite: async () => true,
		...overrides,
	};
}

test("readonly blocks bash and write; outside project path is blocked in all tiers", async () => {
	const ctxReadonly = makeCtx({ getPermissionState: () => ({ tier: "readonly" }) });
	const bashRes = await evaluateToolCallGuard({ toolName: "bash", input: { command: "ls" } }, ctxReadonly);
	assert.equal(bashRes?.block, true);

	const writeRes = await evaluateToolCallGuard({ toolName: "write", input: { path: "a.md", content: "x" } }, ctxReadonly);
	assert.equal(writeRes?.block, true);

	const ctxAuto = makeCtx({ getPermissionState: () => ({ tier: "auto" }) });
	const outside = path.join(os.tmpdir(), "outside-file.md");
	const outRes = await evaluateToolCallGuard({ toolName: "write", input: { path: outside, content: "x" } }, ctxAuto);
	assert.equal(outRes?.block, true);
});

test("ask prompts confirmation on bash and write (allow/deny + subagent prefix); auto allows bash directly", async () => {
	const calls = [];
	const ctxAskAllow = makeCtx({
		confirmPrefix: "[子代理·考据员] ",
		onConfirmWrite: async (req) => {
			calls.push(req);
			return true;
		},
	});
	const bashAllow = await evaluateToolCallGuard({ toolName: "bash", input: { command: "wc -l ch1.md" } }, ctxAskAllow);
	assert.equal(bashAllow, undefined);
	assert.equal(calls.length, 1);
	assert.ok(calls[0].summary.startsWith("[子代理·考据员] $ wc -l ch1.md"));

	const ctxAskDeny = makeCtx({ onConfirmWrite: async () => false });
	const bashDeny = await evaluateToolCallGuard({ toolName: "bash", input: { command: "rm -rf ." } }, ctxAskDeny);
	assert.equal(bashDeny?.block, true);
	assert.ok(bashDeny?.reason.includes("命令执行"));

	const writeDeny = await evaluateToolCallGuard({ toolName: "write", input: { path: "new.md", content: "hi" } }, ctxAskDeny);
	assert.equal(writeDeny?.block, true);
	assert.ok(writeDeny?.reason.includes("文件修改"));

	let prompted = false;
	const ctxAuto = makeCtx({
		getPermissionState: () => ({ tier: "auto" }),
		onConfirmWrite: async () => {
			prompted = true;
			return false;
		},
	});
	const bashAuto = await evaluateToolCallGuard({ toolName: "bash", input: { command: "echo ok" } }, ctxAuto);
	assert.equal(bashAuto, undefined);
	assert.equal(prompted, false);
});

test("fingerprint guard blocks UNREAD/STALE and appends/updates tags on read/write results", async () => {
	const file = path.join(tmpProj, "scene.md");
	fs.writeFileSync(file, "初始正文", "utf8");
	const fpEvents = [];
	const ctx = makeCtx({
		getPermissionState: () => ({ tier: "auto" }),
		onFingerprintEvent: (ev) => fpEvents.push(ev),
	});

	const unread = await evaluateToolCallGuard({ toolName: "write", input: { path: "scene.md", content: "覆盖" } }, ctx);
	assert.equal(unread?.block, true);
	assert.equal(fpEvents[0]?.type, "UNREAD");

	const readOut = await evaluateToolResultGuard(
		{ toolName: "read", input: { path: "scene.md" }, isError: false, content: [{ type: "text", text: "初始正文" }] },
		ctx,
	);
	assert.ok(readOut?.content.some((p) => p.text?.includes("[文件指纹: #")));

	const okEdit = await evaluateToolCallGuard(
		{ toolName: "edit", input: { path: "scene.md", edits: [{ oldText: "初始正文", newText: "新" }] } },
		ctx,
	);
	assert.equal(okEdit, undefined);

	fs.writeFileSync(file, "外部改过的内容", "utf8");
	const stale = await evaluateToolCallGuard(
		{ toolName: "edit", input: { path: "scene.md", edits: [{ oldText: "外部改过的内容", newText: "旧" }] } },
		ctx,
	);
	assert.equal(stale?.block, true);
	assert.equal(fpEvents[1]?.type, "STALE");

	const readAgain = await evaluateToolResultGuard(
		{ toolName: "read", input: { path: "scene.md" }, isError: false, content: [{ type: "text", text: "外部改过的内容" }] },
		ctx,
	);
	assert.ok(readAgain?.content.some((p) => p.text?.includes("[文件指纹: #")));

	const writeOut = await evaluateToolResultGuard(
		{ toolName: "write", input: { path: "scene.md", content: "更新" }, isError: false, content: [{ type: "text", text: "ok" }] },
		ctx,
	);
	assert.ok(writeOut?.content.some((p) => p.text?.includes("[文件指纹已更新: #")));
});

test("ban-words guard rejects in reject mode and appends warning in warn mode", async () => {
	const file = path.join(tmpProj, "ban.md");
	fs.writeFileSync(file, "空白", "utf8");
	const warnings = [];

	const rejectCtx = makeCtx({
		getPermissionState: () => ({ tier: "auto" }),
		getPromptState: () => ({
			mainPromptId: "concise-free",
			moduleIds: ["hard-ban-words", "feiyu-tics"],
			moduleOptions: {
				"hard-ban-words": {
					injectInPrompt: true,
					onWriteAction: "reject",
					customWords: ["禁用词甲"],
				},
			},
			defaultCotLanguage: "zh-CN",
			themeText: "",
		}),
	});
	rejectCtx.fingerprintStore.recordFromDisk(file);

	const blocked = await evaluateToolCallGuard(
		{ toolName: "write", input: { path: "ban.md", content: "这里是禁用词甲，而且这个我认。" } },
		rejectCtx,
	);
	assert.equal(blocked?.block, true);
	assert.ok(blocked?.reason.includes("禁用词甲"));
	assert.ok(blocked?.reason.includes("这个我认"));

	const warnCtx = makeCtx({
		getPermissionState: () => ({ tier: "auto" }),
		onBanWordsWarning: (ev) => warnings.push(ev),
		getPromptState: () => ({
			mainPromptId: "concise-free",
			moduleIds: ["hard-ban-words"],
			moduleOptions: {
				"hard-ban-words": {
					injectInPrompt: true,
					onWriteAction: "warn",
					customWords: ["提示词乙"],
				},
			},
			defaultCotLanguage: "zh-CN",
			themeText: "",
		}),
	});
	warnCtx.fingerprintStore.recordFromDisk(file);

	const allowed = await evaluateToolCallGuard(
		{ toolName: "write", input: { path: "ban.md", content: "这里有提示词乙。" } },
		warnCtx,
	);
	assert.equal(allowed, undefined);

	const warnResult = await evaluateToolResultGuard(
		{ toolName: "write", input: { path: "ban.md", content: "这里有提示词乙。" }, isError: false, content: [{ type: "text", text: "ok" }] },
		warnCtx,
	);
	assert.ok(warnResult?.content.some((p) => p.text?.includes("[禁词提醒: 命中 提示词乙(1次·严格禁止)]")));
	assert.equal(warnings.length, 1);
	assert.deepEqual(warnings[0].hits, ["提示词乙"]);
});

test.after(() => {
	fs.rmSync(tmpHome, { recursive: true, force: true });
	fs.rmSync(tmpProj, { recursive: true, force: true });
});
