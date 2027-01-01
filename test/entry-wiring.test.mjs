import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const TMP_HOME = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-home-"));
const TMP_PI = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-pi-"));
process.env.YOOP_HOME = TMP_HOME;
process.env.PI_CODING_AGENT_DIR = TMP_PI;

const CLI_PATH = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
const { parseCliArgs } = await import("../dist/cli-args.js");
const { YoopApp } = await import("../dist/ui/app.js");
const { createYoopSession } = await import("../dist/agent/session.js");
const { SubagentManager } = await import("../dist/agent/subagents.js");
const { FileFingerprintStore } = await import("../dist/core/fingerprint.js");
const { initYoopProject, isYoopProject, loadProject } = await import("../dist/core/project.js");
const { loadGlobalSettings } = await import("../dist/core/paths.js");
const { t } = await import("../dist/core/i18n.js");
const zhT = (key, vars) => t("zh-CN", key, vars);
const LANG = loadGlobalSettings().uiLanguage;

const TEST_MODEL = {
	id: "test-model",
	name: "Test Model",
	api: "openai-completions",
	provider: "test",
	baseUrl: "http://127.0.0.1:1/v1",
	reasoning: false,
	input: ["text"],
	cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
	contextWindow: 128000,
	maxTokens: 4096,
};

const USAGE = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: 0, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } };

function assistantMessage(content, stopReason) {
	return { role: "assistant", content, api: "openai-completions", provider: "test", model: "test-model", usage: USAGE, stopReason, timestamp: Date.now() };
}

function makeStream(final) {
	return {
		async *[Symbol.asyncIterator]() {
			yield { type: "done", reason: final.stopReason === "toolUse" ? "toolUse" : "stop", message: final };
		},
		async result() {
			return final;
		},
	};
}

function makeGatedRuntime(toolCalls = [], finalText = "done") {
	const seen = [];
	let call = 0;
	const runtime = {
		hasConfiguredAuth: () => true,
		getModel: () => TEST_MODEL,
		async getAvailable() {
			return [TEST_MODEL];
		},
		streamSimple(_model, context) {
			call++;
			seen.push(context.messages);
			if (call === 1 && toolCalls.length > 0) {
				return makeStream(assistantMessage(toolCalls, "toolUse"));
			}
			return makeStream(assistantMessage([{ type: "text", text: finalText }], "stop"));
		},
	};
	return { runtime, seen };
}

function toolResultsFrom(messages) {
	if (!messages) return {};
	return Object.fromEntries(
		messages
			.filter((m) => m.role === "toolResult")
			.map((m) => [m.toolCallId, (m.content ?? []).map((p) => p.text ?? "").join("\n")]),
	);
}

function stubOverlays(script = []) {
	const calls = { selectMenu: [], confirmDialog: [], promptTextInput: [], previews: [] };
	return {
		calls,
		async selectMenu(title, items, opts) {
			calls.selectMenu.push({ title, items, opts });
			return script.shift() ?? null;
		},
		async confirmDialog(...args) {
			calls.confirmDialog.push(args);
			return false;
		},
		async promptTextInput(...args) {
			calls.promptTextInput.push(args);
			return null;
		},
		async showPreview(...args) {
			calls.previews.push(args);
		},
	};
}

test("YoopApp --project binds existing and freshly initialized projects without opening the picker", async () => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-proj-"));
	try {
		const fresh = path.join(root, "fresh-book");
		const appNew = new YoopApp({ project: fresh });
		appNew.overlays = { selectMenu: async () => assert.fail("picker must not open with --project") };
		assert.equal(await appNew.ensureProjectBound(), true);
		assert.equal(isYoopProject(fresh), true);
		assert.equal(appNew.project.root, path.resolve(fresh));
		assert.equal(appNew.project.config.name, "fresh-book");

		const existing = path.join(root, "existing-book");
		initYoopProject(existing, { name: "旧书名", mainPrompt: "concise-free" });
		const appOld = new YoopApp({ project: existing });
		appOld.overlays = { selectMenu: async () => assert.fail("picker must not open with --project") };
		assert.equal(await appOld.ensureProjectBound(), true);
		assert.equal(appOld.project.root, path.resolve(existing));
		assert.equal(appOld.project.config.name, "旧书名");
		assert.equal(appOld.project.config.mainPrompt, "concise-free");
	} finally {
		fs.rmSync(root, { recursive: true, force: true });
	}
});

test("YoopApp without --project always opens the mandatory picker and honors cancel/selection", async () => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-picker-"));
	try {
		initYoopProject(root, { name: "候选书" });
		const app = new YoopApp();
		const overlays = stubOverlays([null, root]);
		app.overlays = overlays;

		assert.equal(await app.ensureProjectBound(), false);
		assert.equal(app.project, null);
		assert.equal(overlays.calls.selectMenu.length, 1);
		const first = overlays.calls.selectMenu[0];
		assert.equal(first.title, t(LANG, "selectProject"), "mandatory picker title must be used");
		assert.equal(first.opts.footerHint, t(LANG, "hintSelectQuit"));
		assert.ok(first.items.some((item) => item.value === root));

		assert.equal(await app.ensureProjectBound(), true);
		assert.equal(app.project.root, path.resolve(root));
	} finally {
		fs.rmSync(root, { recursive: true, force: true });
	}
});

test("invalid defaultPermission in settings.json fails closed to ask at the App boundary", () => {
	const settingsFile = path.join(TMP_HOME, "settings.json");
	fs.mkdirSync(path.dirname(settingsFile), { recursive: true });
	try {
		fs.writeFileSync(settingsFile, JSON.stringify({ defaultPermission: "readOnly" }), "utf8");
		const app = new YoopApp();
		assert.equal(app.globalSettings.defaultPermission, "ask");
		assert.equal(app.getEffectivePermissionState().tier, "ask");
	} finally {
		fs.writeFileSync(settingsFile, "{}", "utf8");
	}
});

test("createYoopSession registers tool-guard and syncTools follows permission tiers", async () => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-session-"));
	const project = initYoopProject(root, { name: "session-book" });
	let tier = "readonly";
	const confirms = [];
	let approve = false;
	const manager = new SubagentManager({ onChange: () => {} });
	const { runtime } = makeGatedRuntime();
	const handle = await createYoopSession({
		project: loadProject(root) ?? project,
		getPromptState: () => ({ mainPromptId: "concise-free", moduleIds: [], moduleOptions: {}, defaultCotLanguage: "zh-CN", themeText: "" }),
		getPermissionState: () => ({ tier }),
		onConfirmWrite: async (req) => {
			confirms.push(req);
			return approve;
		},
		subagentManager: manager,
		modelRuntime: runtime,
		model: TEST_MODEL,
		thinkingLevel: "off",
	});
	const bashCall = (id) => ({ toolCall: { type: "toolCall", id, name: "bash", arguments: { command: "echo hi" } }, args: { command: "echo hi" } });
	try {
		const readonlyTools = handle.session.getActiveToolNames();
		assert.ok(readonlyTools.includes("read"));
		assert.ok(readonlyTools.includes("subagent"));
		assert.equal(readonlyTools.includes("bash"), false);
		assert.equal(readonlyTools.includes("write"), false);
		assert.equal(readonlyTools.includes("send_message"), false);
		assert.deepEqual(await handle.session.agent.beforeToolCall(bashCall("c1")), { block: true, reason: "只读档禁用 bash" });

		tier = "ask";
		handle.syncTools();
		for (const name of ["write", "edit", "bash", "send_message", "subagent"]) {
			assert.ok(handle.session.getActiveToolNames().includes(name), `ask tier must expose ${name}`);
		}
		const denied = await handle.session.agent.beforeToolCall(bashCall("c2"));
		assert.equal(confirms.length, 1);
		assert.equal(confirms[0].summary, "$ echo hi");
		assert.equal(confirms[0].target, "echo hi");
		assert.equal(denied?.block, true);
		assert.match(denied.reason, /拒绝了命令执行/);

		approve = true;
		assert.equal(await handle.session.agent.beforeToolCall(bashCall("c3")), undefined);
		assert.equal(confirms.length, 2);

		tier = "auto";
		handle.syncTools();
		assert.equal(await handle.session.agent.beforeToolCall(bashCall("c4")), undefined);
		assert.equal(confirms.length, 2, "auto tier must not ask for confirmation");
	} finally {
		handle.session.dispose();
		fs.rmSync(root, { recursive: true, force: true });
	}
});

test("subagents register tool-guard and inherit readonly vs parent permission tiers", async () => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-sub-"));
	const outside = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-out-"));
	const outsideFile = path.join(outside, "secret.txt");
	fs.writeFileSync(outsideFile, "secret", "utf8");
	initYoopProject(root, { name: "sub-book" });
	const project = loadProject(root);
	const promptState = () => ({ mainPromptId: "concise-free", moduleIds: [], moduleOptions: {}, defaultCotLanguage: "zh-CN", themeText: "" });

	async function runCase({ toolCalls, readOnly, tier, approve }) {
		const { runtime, seen } = makeGatedRuntime(toolCalls);
		const confirms = [];
		const manager = new SubagentManager({ onChange: () => {} });
		const opts = {
			role: "测试子代理",
			task: "执行工具",
			project,
			getPromptState: promptState,
			getPermissionState: () => ({ tier }),
			onConfirmWrite: async (req) => {
				confirms.push(req);
				return approve;
			},
			modelRuntime: runtime,
			model: TEST_MODEL,
			thinkingLevel: "off",
			fingerprintStore: new FileFingerprintStore(),
		};
		if (readOnly !== undefined) opts.readOnly = readOnly;
		const record = await manager.runSubagent(opts);
		manager.abortAll();
		return { record, confirms, results: toolResultsFrom(seen[1]) };
	}
	try {
		// Default readOnly=true under parent auto: restricted tools never register; guard still blocks outside reads
		const readonlyCase = await runCase({
			toolCalls: [
				{ type: "toolCall", id: "c1", name: "bash", arguments: { command: "echo nope" } },
				{ type: "toolCall", id: "c2", name: "read", arguments: { path: outsideFile } },
			],
			tier: "auto",
			approve: true,
		});
		assert.equal(readonlyCase.record.status, "done");
		assert.equal(readonlyCase.record.readOnly, true);
		assert.equal(readonlyCase.confirms.length, 0);
		assert.match(readonlyCase.results.c1, /Tool bash not found/);
		assert.match(readonlyCase.results.c2, /越界访问/);

		// readOnly=false inherits ask: bash asks via subagent-prefixed confirmation and denial is enforced
		const askCase = await runCase({
			toolCalls: [{ type: "toolCall", id: "c3", name: "bash", arguments: { command: "echo hi" } }],
			readOnly: false,
			tier: "ask",
			approve: false,
		});
		assert.equal(askCase.record.status, "done");
		assert.equal(askCase.record.readOnly, false);
		assert.equal(askCase.confirms.length, 1);
		assert.equal(askCase.confirms[0].summary, "[子代理·测试子代理] $ echo hi");
		assert.match(askCase.results.c3, /作者拒绝了子代理「测试子代理」的操作/);

		// readOnly=false inherits auto: bash executes without confirmation
		const autoCase = await runCase({
			toolCalls: [{ type: "toolCall", id: "c4", name: "bash", arguments: { command: "echo subagent-bash-ok" } }],
			readOnly: false,
			tier: "auto",
			approve: true,
		});
		assert.equal(autoCase.record.status, "done");
		assert.equal(autoCase.confirms.length, 0);
		assert.match(autoCase.results.c4, /subagent-bash-ok/);
	} finally {
		fs.rmSync(root, { recursive: true, force: true });
		fs.rmSync(outside, { recursive: true, force: true });
	}
});

test("CLI usage errors exit non-zero and --json stays machine-readable", () => {
	const noProject = spawnSync(process.execPath, [CLI_PATH, "-p", "hi"], { encoding: "utf8", input: "" });
	assert.equal(noProject.status, 1);
	assert.match(noProject.stderr, /必须通过 --project/);

	const noProjectJson = spawnSync(process.execPath, [CLI_PATH, "-p", "hi", "--json"], { encoding: "utf8", input: "" });
	assert.equal(noProjectJson.status, 1);
	const parsed = JSON.parse(noProjectJson.stdout);
	assert.equal(parsed.ok, false);
	assert.equal(parsed.sessionId, "");
	assert.match(parsed.error, /必须通过 --project/);

	const noPrompt = spawnSync(process.execPath, [CLI_PATH, "--project", TMP_HOME, "-p"], { encoding: "utf8", input: "" });
	assert.equal(noPrompt.status, 1);
	assert.match(noPrompt.stderr, /缺少任务文本/);

	const printOnly = parseCliArgs(["--print"]);
	assert.equal(printOnly.printMode, true);
	assert.equal(printOnly.prompt, null);
	const flagNext = parseCliArgs(["-p", "--mode", "readonly", "--json"]);
	assert.equal(flagNext.printMode, true);
	assert.equal(flagNext.prompt, null);
	assert.equal(flagNext.mode, "readonly");
	assert.equal(flagNext.json, true);
	assert.throws(() => parseCliArgs(["--session"]), /缺少取值/);
	assert.equal(parseCliArgs(["-h"]).help, true);
	assert.equal(parseCliArgs(["-v"]).version, true);
});

test.after(() => {
	fs.rmSync(TMP_HOME, { recursive: true, force: true });
	fs.rmSync(TMP_PI, { recursive: true, force: true });
});
