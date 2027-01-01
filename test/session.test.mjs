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
const { t } = await import("../dist/core/i18n.js");
const zhT = (key, vars) => t("zh-CN", key, vars);

function mailboxCount(sessionId) {
	const dir = path.join(TMP_HOME, "mailbox", sessionId);
	return fs.existsSync(dir) ? fs.readdirSync(dir).filter((n) => n.endsWith(".json")).length : 0;
}

test("auth/models paths stay under YOOP_HOME/agent and runtime never writes PI_CODING_AGENT_DIR", async () => {
	const { resolveAuthAndModelsPaths, createYoopModelRuntime, pickInitialModel } = await import("../dist/agent/session.js");

	const paths = resolveAuthAndModelsPaths();
	assert.equal(paths.authPath, path.join(TMP_HOME, "agent", "auth.json"));
	assert.equal(paths.modelsPath, path.join(TMP_HOME, "agent", "models.json"));
	assert.equal("usingPiFallback" in paths, false);
	assert.equal("piSettingsPath" in paths, false);

	const piAuth = path.join(TMP_PI, "auth.json");
	const piModels = path.join(TMP_PI, "models.json");
	fs.writeFileSync(piAuth, JSON.stringify({ deepseek: { type: "api_key", key: "pi-sentinel" } }));
	fs.writeFileSync(piModels, JSON.stringify({ providers: { deepseek: { name: "Pi DeepSeek", baseUrl: "https://pi.example/v1" } } }));
	const snapshotPi = () =>
		fs.readdirSync(TMP_PI).sort().map((n) => [n, fs.readFileSync(path.join(TMP_PI, n), "utf8")]);
	const before = snapshotPi();

	const rt = await createYoopModelRuntime();
	assert.equal(rt.authPath, path.join(TMP_HOME, "agent", "auth.json"));
	assert.equal(rt.modelsPath, path.join(TMP_HOME, "agent", "models.json"));
	assert.deepEqual(snapshotPi(), before, "Pi agent dir must stay byte-identical (read only)");
	assert.equal(fs.existsSync(path.join(TMP_PI, "models-store.json")), false);

	const models = [
		{ provider: "a", id: "x" },
		{ provider: "b", id: "y" },
	];
	assert.deepEqual(pickInitialModel(models, { defaultProvider: "b", defaultModel: "y" }), models[1]);
	assert.deepEqual(pickInitialModel(models, {}), models[0]);
});

test("importFromPiAgent merges auth.json/models.json idempotently and never mutates Pi dir", async () => {
	const { importFromPiAgent } = await import("../dist/core/pi-import.js");
	const yoopAgent = path.join(TMP_HOME, "agent");
	fs.mkdirSync(yoopAgent, { recursive: true });
	const yoopAuth = path.join(yoopAgent, "auth.json");
	const yoopModels = path.join(yoopAgent, "models.json");
	fs.writeFileSync(yoopAuth, JSON.stringify({ deepseek: { type: "api_key", key: "yoop-key" } }));
	fs.writeFileSync(
		yoopModels,
		JSON.stringify({
			providers: {
				deepseek: { name: "Yoop DeepSeek", api: "openai-completions", baseUrl: "https://yoop.example/v1", models: [{ id: "yoop-ds" }] },
			},
		}),
	);

	fs.writeFileSync(
		path.join(TMP_PI, "auth.json"),
		JSON.stringify({
			deepseek: { type: "api_key", key: "pi-key" },
			kimi: { type: "api_key", key: "pi-kimi" },
		}),
	);
	fs.writeFileSync(
		path.join(TMP_PI, "models.json"),
		JSON.stringify({
			providers: {
				deepseek: { name: "Pi DeepSeek", baseUrl: "https://pi.example/v1" },
				mimo: { name: "Pi MiMo", baseUrl: "https://mimo.example/v1", models: [{ id: "mimo-x" }] },
			},
		}),
	);
	const snapshotPi = () =>
		fs.readdirSync(TMP_PI).sort().map((n) => [n, fs.readFileSync(path.join(TMP_PI, n), "utf8")]);
	const piBefore = snapshotPi();

	const first = importFromPiAgent();
	assert.deepEqual(first.authAdded, ["kimi"]);
	assert.deepEqual(first.authSkipped, ["deepseek"]);
	assert.deepEqual(first.modelsAdded, ["mimo"]);
	assert.deepEqual(first.modelsSkipped, ["deepseek"]);
	assert.deepEqual(first.warnings, []);

	const authAfter = JSON.parse(fs.readFileSync(yoopAuth, "utf8"));
	assert.equal(authAfter.deepseek.key, "yoop-key", "existing yoop credential must not be overwritten");
	assert.equal(authAfter.kimi.key, "pi-kimi");
	const modelsAfter = JSON.parse(fs.readFileSync(yoopModels, "utf8"));
	assert.equal(modelsAfter.providers.deepseek.name, "Yoop DeepSeek", "existing yoop model config must win");
	assert.equal(modelsAfter.providers.mimo.name, "Pi MiMo");
	assert.deepEqual(Object.keys(modelsAfter.providers).sort(), ["deepseek", "mimo"]);

	const authBytes = fs.readFileSync(yoopAuth, "utf8");
	const modelsBytes = fs.readFileSync(yoopModels, "utf8");
	const second = importFromPiAgent();
	assert.deepEqual(second.authAdded, []);
	assert.deepEqual(second.modelsAdded, []);
	assert.deepEqual(second.authSkipped.sort(), ["deepseek", "kimi"]);
	assert.deepEqual(second.modelsSkipped.sort(), ["deepseek", "mimo"]);
	assert.equal(fs.readFileSync(yoopAuth, "utf8"), authBytes, "re-import must not duplicate or rewrite auth entries");
	assert.equal(fs.readFileSync(yoopModels, "utf8"), modelsBytes, "re-import must not duplicate or rewrite model entries");
	assert.deepEqual(snapshotPi(), piBefore, "import reads Pi dir only");
});

test("importFromPiAgent reports missing Pi config and invalid JSON without touching yoop files", async () => {
	const { importFromPiAgent } = await import("../dist/core/pi-import.js");
	const emptyPi = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-pi-empty-"));
	const prevPi = process.env.PI_CODING_AGENT_DIR;
	const prevYoop = process.env.YOOP_HOME;
	const freshHome = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-home-empty-"));
	try {
		process.env.PI_CODING_AGENT_DIR = emptyPi;
		process.env.YOOP_HOME = freshHome;
		const res = importFromPiAgent();
		assert.deepEqual(res.authAdded, []);
		assert.deepEqual(res.modelsAdded, []);
		assert.ok(res.warnings.some((w) => w.includes("Pi")));
		assert.equal(fs.existsSync(path.join(freshHome, "agent", "auth.json")), false);
		assert.equal(fs.existsSync(path.join(freshHome, "agent", "models.json")), false);

		fs.writeFileSync(path.join(emptyPi, "auth.json"), "{broken");
		const bad = importFromPiAgent();
		assert.ok(bad.warnings.some((w) => w.includes("auth.json")));
		assert.equal(fs.existsSync(path.join(freshHome, "agent", "auth.json")), false);
	} finally {
		process.env.PI_CODING_AGENT_DIR = prevPi;
		process.env.YOOP_HOME = prevYoop;
		fs.rmSync(emptyPi, { recursive: true, force: true });
		fs.rmSync(freshHome, { recursive: true, force: true });
	}
});

test("/model menu exposes a user-triggered 「从 Pi 导入」 option that merges into YOOP_HOME/agent", async () => {
	const { runModelMenu } = await import("../dist/ui/menus/model-menu.js");
	const { importFromPiAgent } = await import("../dist/core/pi-import.js");

	const yoopAgent = path.join(TMP_HOME, "agent");
	const yoopAuth = path.join(yoopAgent, "auth.json");
	const yoopModels = path.join(yoopAgent, "models.json");
	fs.writeFileSync(yoopAuth, "{}");
	fs.writeFileSync(yoopModels, JSON.stringify({ providers: {} }));
	fs.writeFileSync(path.join(TMP_PI, "auth.json"), JSON.stringify({ glm: { type: "api_key", key: "glm-pi-key" } }));
	fs.writeFileSync(path.join(TMP_PI, "models.json"), JSON.stringify({ providers: { glm: { name: "Pi GLM" } } }));

	const notices = [];
	const menus = [];
	let selectCount = 0;
	const models = [{ provider: "deepseek", id: "m1" }];
	const runtime = {
		getAvailable: async () => models,
		refresh: async () => ({}),
	};
	const ctx = {
		overlays: {
			async selectMenu(title, items) {
				menus.push({ title, items });
				selectCount++;
				return selectCount === 1 ? "import-pi" : null;
			},
		},
		globalSettings: {},
		getModelRuntime: () => runtime,
		getAgentHandle: () => ({ session: { model: models[0], setModel: async () => {} }, syncTools() {} }),
		getAvailableModels: () => models,
		setAvailableModels: () => {},
		getProject: () => ({ root: TMP_HOME, config: { name: "p" } }),
		getEffectivePermissionState: () => ({ tier: "ask" }),
		t: zhT,
		permLabel: (tier) => tier,
		appendNotice: (msg, level) => notices.push([level, msg]),
		updateStatusBar: () => {},
	};
	await runModelMenu(ctx);
	assert.ok(menus[0].items.some((i) => i.value === "import-pi"), "model menu must offer the Pi import option");
	const importedAuth = JSON.parse(fs.readFileSync(yoopAuth, "utf8"));
	assert.equal(importedAuth.glm.key, "glm-pi-key");
	const importedModels = JSON.parse(fs.readFileSync(yoopModels, "utf8"));
	assert.equal(importedModels.providers.glm.name, "Pi GLM");
	assert.ok(notices.some(([, msg]) => msg.includes("导入")));

	// Repeat import through the same menu path must stay idempotent
	selectCount = 0;
	await runModelMenu(ctx);
	const againAuth = JSON.parse(fs.readFileSync(yoopAuth, "utf8"));
	assert.deepEqual(Object.keys(againAuth), ["glm"]);
	assert.equal(importFromPiAgent().authAdded.length, 0);
});

test("mailbox claim protocol is crash-recoverable (no stranded .reading leftovers; peek before ack)", async () => {
	const { listMailboxMessages, acknowledgeMailboxMessages, drainMailbox, deliverMailboxMessage } = await import(
		"../dist/core/mailbox.js"
	);
	const { getYoopPaths } = await import("../dist/core/paths.js");
	const sender = "s-gapxya";
	const receiver = "s-gapxyb";
	const mailboxDir = path.join(getYoopPaths().mailboxDir, receiver);
	const deliver = (text) => deliverMailboxMessage({ fromSessionId: sender, toSessionId: receiver, text });
	deliver("第一条");
	const files = fs.readdirSync(mailboxDir).filter((n) => n.endsWith(".json"));
	assert.equal(files.length, 1);
	const original = path.join(mailboxDir, files[0]);
	const stranded = `${original}.reading.99999999`;
	fs.renameSync(original, stranded);

	const peeked = listMailboxMessages(receiver);
	assert.equal(peeked.length, 1);
	assert.equal(peeked[0].text, "第一条");
	assert.equal(fs.existsSync(stranded), false, "dead-pid .reading leftover must be recovered");
	assert.equal(fs.existsSync(original), true, "peek must not delete the message");
	assert.equal(listMailboxMessages(receiver).length, 1, "crash between peek and ack keeps the message for redelivery");
	acknowledgeMailboxMessages(receiver, [peeked[0].id]);
	assert.equal(listMailboxMessages(receiver).length, 0);

	deliver("第二条");
	const files2 = fs.readdirSync(mailboxDir).filter((n) => n.endsWith(".json"));
	const original2 = path.join(mailboxDir, files2[0]);
	fs.renameSync(original2, `${original2}.reading.${process.pid}`);
	const drained = drainMailbox(receiver);
	assert.equal(drained.length, 1);
	assert.equal(drained[0].text, "第二条");
	assert.equal(drainMailbox(receiver).length, 0);
});

test("MailboxWatcher keeps messages on disk while busy and stop() never loses them", async () => {
	const { MailboxWatcher } = await import("../dist/ui/mailbox-watcher.js");
	const { deliverMailboxMessage } = await import("../dist/core/mailbox.js");
	const sender = "s-bugxya";
	const receiver = "s-bugxyb";
	let busy = true;
	const delivered = [];
	const notices = [];
	const watcher = new MailboxWatcher({
		isBusy: () => busy,
		t: zhT,
		confirmDelivery: async () => true,
		onDeliver: (msgs) => delivered.push(...msgs),
		onNotice: (msg) => notices.push(msg),
		pollIntervalMs: 60_000,
		heartbeatIntervalMs: 60_000,
	});
	watcher.start({ sessionId: receiver, projectRoot: TMP_HOME, projectName: "demo" });
	deliverMailboxMessage({ fromSessionId: sender, toSessionId: receiver, text: "忙碌时到达" });
	watcher.pollNow();
	watcher.pollNow();
	assert.equal(delivered.length, 0);
	assert.equal(mailboxCount(receiver), 1, "busy watcher must not remove mailbox files");
	assert.equal(notices.length, 1, "new messages are announced once while busy");

	watcher.stop();
	assert.equal(mailboxCount(receiver), 1, "stop() must not discard undelivered messages");

	busy = false;
	const delivered2 = [];
	const watcher2 = new MailboxWatcher({
		isBusy: () => false,
		t: zhT,
		confirmDelivery: async () => true,
		onDeliver: (msgs) => delivered2.push(...msgs),
		onNotice: () => {},
		pollIntervalMs: 60_000,
		heartbeatIntervalMs: 60_000,
	});
	watcher2.start({ sessionId: receiver, projectRoot: TMP_HOME, projectName: "demo" });
	await new Promise((r) => setTimeout(r, 20));
	assert.equal(delivered2.length, 1);
	assert.equal(delivered2[0].text, "忙碌时到达");
	assert.equal(mailboxCount(receiver), 0);
	watcher2.stop();
});

test("stopping while a delivery confirmation is pending keeps the message on disk", async () => {
	const { MailboxWatcher } = await import("../dist/ui/mailbox-watcher.js");
	const { deliverMailboxMessage } = await import("../dist/core/mailbox.js");
	const sender = "s-bugxyc";
	const receiver = "s-bugxyd";
	let resolveConfirm;
	const delivered = [];
	const watcher = new MailboxWatcher({
		isBusy: () => false,
		t: zhT,
		confirmDelivery: () =>
			new Promise((r) => {
				resolveConfirm = r;
			}),
		onDeliver: (msgs) => delivered.push(...msgs),
		onNotice: () => {},
		pollIntervalMs: 60_000,
		heartbeatIntervalMs: 60_000,
	});
	watcher.start({ sessionId: receiver, projectRoot: TMP_HOME, projectName: "demo" });
	deliverMailboxMessage({ fromSessionId: sender, toSessionId: receiver, text: "确认中切换" });
	watcher.pollNow();
	assert.equal(typeof resolveConfirm, "function");
	watcher.stop();
	resolveConfirm(true);
	await new Promise((r) => setTimeout(r, 20));
	assert.equal(delivered.length, 0);
	assert.equal(mailboxCount(receiver), 1, "cancelled confirmation must keep the message in the mailbox");
});

test("detectAssistantFailure maps error/aborted assistant stop reasons to ok:false errors", async () => {
	const { detectAssistantFailure } = await import("../dist/agent/headless.js");
	assert.equal(detectAssistantFailure({ messages: [{ role: "user" }, { role: "assistant", stopReason: "stop" }] }), null);
	assert.equal(
		detectAssistantFailure({
			messages: [{ role: "user" }, { role: "assistant", stopReason: "error", errorMessage: "401 invalid api key" }],
		}),
		"401 invalid api key",
	);
	assert.equal(detectAssistantFailure({ messages: [{ role: "assistant", stopReason: "error" }] }), "模型返回错误");
	assert.equal(detectAssistantFailure({ messages: [{ role: "assistant", stopReason: "aborted" }] }), "模型请求已中止");
	assert.equal(detectAssistantFailure({ messages: [] }), null);
});

test("runHeadlessPrompt catches initialization failures and returns structured ok:false", async () => {
	const { runHeadlessPrompt } = await import("../dist/agent/headless.js");
	const badRoot = path.join(TMP_HOME, "not-a-dir.txt");
	fs.writeFileSync(badRoot, "x");
	const res = await runHeadlessPrompt({ projectRoot: badRoot, prompt: "hi", jsonOutput: true });
	assert.equal(res.ok, false);
	assert.equal(res.sessionId, "");
	assert.equal(res.modelId, "");
	assert.ok(res.error && res.error.length > 0);
});

test("CLI --json emits a valid JSON error object on initialization failure", () => {
	const badRoot = path.join(TMP_HOME, "not-a-dir.txt");
	fs.writeFileSync(badRoot, "x");
	const res = spawnSync(process.execPath, [CLI_PATH, "--project", badRoot, "-p", "hi", "--json"], {
		encoding: "utf8",
		input: "",
	});
	assert.equal(res.status, 1);
	const parsed = JSON.parse(res.stdout);
	assert.equal(parsed.ok, false);
	assert.ok(parsed.error);
});

test("cli arg parser accepts dash-leading values, --flag=value, and -- terminator; rejects missing/invalid values", async () => {
	const { parseCliArgs } = await import("../dist/cli-args.js");
	const a = parseCliArgs(["--project", "proj", "-p", "- 目标：续写第 3 章\n- 必读：大纲.md"]);
	assert.equal(a.project, "proj");
	assert.equal(a.printMode, true);
	assert.equal(a.prompt, "- 目标：续写第 3 章\n- 必读：大纲.md");

	const b = parseCliArgs(["--project", "proj", "-p", "--mode", "readonly", "--json"]);
	assert.equal(b.printMode, true);
	assert.equal(b.prompt, null);
	assert.equal(b.mode, "readonly");
	assert.equal(b.json, true);

	const c = parseCliArgs(["--project=dir", "-p=任务说明", "--thinking=high"]);
	assert.equal(c.project, "dir");
	assert.equal(c.prompt, "任务说明");
	assert.equal(c.thinking, "high");

	const d = parseCliArgs(["--project", "dir", "-p", "--", "- 目标：续写"]);
	assert.equal(d.prompt, "- 目标：续写");

	const e = parseCliArgs(["--project", "-dash-dir"]);
	assert.equal(e.project, "-dash-dir");

	assert.throws(() => parseCliArgs(["--mode"]), /缺少取值/);
	assert.throws(() => parseCliArgs(["--project", "--session", "s.jsonl"]), /缺少取值/);
	assert.throws(() => parseCliArgs(["--thinking"]), /缺少取值/);
	assert.equal(parseCliArgs(["--help"]).help, true);
});

test("CLI exits non-zero with allowed values on invalid/missing --mode/--thinking instead of falling back", () => {
	const badMode = spawnSync(process.execPath, [CLI_PATH, "--project", TMP_HOME, "-p", "hi", "--mode", "read-only"], {
		encoding: "utf8",
		input: "",
	});
	assert.equal(badMode.status, 1);
	assert.match(badMode.stderr, /readonly \| ask \| auto/);

	const badModeJson = spawnSync(
		process.execPath,
		[CLI_PATH, "--project", TMP_HOME, "-p", "hi", "--mode", "read-only", "--json"],
		{ encoding: "utf8", input: "" },
	);
	assert.equal(badModeJson.status, 1);
	const parsed = JSON.parse(badModeJson.stdout);
	assert.equal(parsed.ok, false);
	assert.match(parsed.error, /无效的 --mode/);

	const badThinking = spawnSync(process.execPath, [CLI_PATH, "--project", TMP_HOME, "-p", "hi", "--thinking", "bad"], {
		encoding: "utf8",
		input: "",
	});
	assert.equal(badThinking.status, 1);
	assert.match(badThinking.stderr, /off \| minimal \| low \| medium \| high \| xhigh/);

	const missingMode = spawnSync(process.execPath, [CLI_PATH, "--project", TMP_HOME, "-p", "hi", "--mode"], {
		encoding: "utf8",
		input: "",
	});
	assert.equal(missingMode.status, 1);
	assert.match(missingMode.stderr, /缺少取值/);
});

test("--prompt-file only consumes Yoop's own temp prompt files and never deletes arbitrary paths", async () => {
	const { consumeOwnedPromptFile, writeTempPromptFile } = await import("../dist/core/tmp-files.js");
	const { getYoopPaths } = await import("../dist/core/paths.js");
	const arbitrary = path.join(TMP_HOME, "notes.md");
	fs.writeFileSync(arbitrary, "用户笔记");
	assert.throws(() => consumeOwnedPromptFile(arbitrary), /--prompt-file/);
	assert.equal(fs.readFileSync(arbitrary, "utf8"), "用户笔记", "arbitrary file must not be deleted");

	const tmpDir = getYoopPaths().tmpDir;
	const disguised = path.join(tmpDir, "notes.md");
	fs.mkdirSync(tmpDir, { recursive: true });
	fs.writeFileSync(disguised, "伪装文件");
	assert.throws(() => consumeOwnedPromptFile(disguised), /--prompt-file/);
	assert.equal(fs.existsSync(disguised), true);

	const stale = path.join(tmpDir, `btw-${Date.now() - 90_000_000}-deadbeef.txt`);
	fs.writeFileSync(stale, "旧文件");
	const oldTime = new Date(Date.now() - 48 * 3600 * 1000);
	fs.utimesSync(stale, oldTime, oldTime);
	const owned = writeTempPromptFile("请续写下一章");
	assert.equal(fs.existsSync(stale), false, "stale temp prompt files must be pruned");
	assert.equal(consumeOwnedPromptFile(owned), "请续写下一章");
	assert.equal(fs.existsSync(owned), false);
	assert.throws(() => consumeOwnedPromptFile(owned), /找不到/);

	const res = spawnSync(process.execPath, [CLI_PATH, "--prompt-file", arbitrary], { encoding: "utf8", input: "" });
	assert.equal(res.status, 1);
	assert.match(res.stderr, /--prompt-file/);
	assert.equal(fs.readFileSync(arbitrary, "utf8"), "用户笔记");
});

test("StreamPreview builds the 2-line preview incrementally and stays linear on large outputs", async () => {
	const { StreamPreview } = await import("../dist/agent/stream-preview.js");
	const p = new StreamPreview();
	assert.equal(p.render(), "");
	p.push("第一行\n第二行\n  第三行");
	assert.equal(p.render(), "第二行 / 第三行");
	p.push(" 继续\n第四行内容\n");
	assert.equal(p.render(), "第三行 继续 / 第四行内容");

	const long = "x".repeat(100);
	const p2 = new StreamPreview();
	p2.push(`${long}\n${long}\nshort`);
	assert.equal(p2.render(), `…${"x".repeat(72)} / short`);

	const big = new StreamPreview();
	const chunk = `${"段落内容".repeat(10)}\n`;
	const t0 = performance.now();
	for (let i = 0; i < 4000; i++) big.push(chunk);
	const elapsed = performance.now() - t0;
	assert.ok(elapsed < 150, `incremental preview too slow: ${elapsed.toFixed(1)}ms`);
	assert.ok(big.render().endsWith("段落内容".repeat(10)));
});

test("cli fast paths avoid static UI/agent imports and --version/--help stay minimal", () => {
	const cliSrc = fs.readFileSync(CLI_PATH, "utf8");
	assert.equal(/^\s*import[\s\S]*?from\s+["']\.\/ui\/app\.js["']/m.test(cliSrc), false, "cli must not statically import ui/app");
	assert.equal(
		/^\s*import[\s\S]*?from\s+["']\.\/agent\/headless\.js["']/m.test(cliSrc),
		false,
		"cli must not statically import agent/headless",
	);
	assert.equal(/^\s*import[\s\S]*?from\s+["']\.\/ui\/theme\.js["']/m.test(cliSrc), false, "cli must not statically import ui/theme");
	assert.match(cliSrc, /import\(["']\.\/ui\/app\.js["']\)/);
	assert.match(cliSrc, /import\(["']\.\/agent\/headless\.js["']\)/);

	const version = spawnSync(process.execPath, [CLI_PATH, "--version"], { encoding: "utf8" });
	assert.equal(version.status, 0);
	assert.match(version.stdout, /^yoop \d/);
	const help = spawnSync(process.execPath, [CLI_PATH, "--help"], { encoding: "utf8" });
	assert.equal(help.status, 0);
	assert.match(help.stdout, /--mode readonly\|ask\|auto/);
	assert.match(help.stdout, /--flag=值/);
});

test("stopActiveSessionWork aborts in-flight turn and subagents and waits for them to settle", async () => {
	const { stopActiveSessionWork } = await import("../dist/ui/session-actions.js");
	const { SubagentManager } = await import("../dist/agent/subagents.js");
	const events = [];
	const ac = new AbortController();
	ac.signal.addEventListener("abort", () => events.push("activeTaskAbort"));
	let releaseRun;
	const manager = new SubagentManager({ onChange: () => {} });
	manager.runSubagentCore = async () => {
		events.push("subagent-started");
		await new Promise((r) => {
			releaseRun = r;
		});
		events.push("subagent-settled");
		return manager.createRecord({ role: "r", task: "t" });
	};
	const runPromise = manager.runSubagent({});
	await Promise.resolve();
	assert.equal(typeof releaseRun, "function");
	const session = {
		abortRetry() {
			events.push("abortRetry");
		},
		async abort() {
			events.push("session-abort-start");
			await new Promise((r) => setTimeout(r, 10));
			events.push("session-abort-done");
		},
	};
	let releaseTask;
	const activeTask = new Promise((resolve) => {
		releaseTask = resolve;
	}).then(() => events.push("task-settled"));
	let stopResolved = false;
	const stopPromise = stopActiveSessionWork({
		activeTaskAbort: ac,
		session,
		subagentManager: manager,
		activeTask,
	}).then(() => {
		stopResolved = true;
		events.push("stop-resolved");
	});
	await new Promise((r) => setTimeout(r, 25));
	assert.equal(stopResolved, false, "must wait for the active task and subagent to settle");
	releaseTask();
	releaseRun();
	await stopPromise;
	await runPromise;
	assert.equal(stopResolved, true);
	assert.ok(events.includes("activeTaskAbort"));
	assert.ok(events.includes("abortRetry"));
	assert.ok(events.indexOf("session-abort-done") < events.indexOf("stop-resolved"));
	assert.ok(events.indexOf("task-settled") < events.indexOf("stop-resolved"));
	assert.ok(events.indexOf("subagent-settled") < events.indexOf("stop-resolved"));
	manager.abortAll();
});

test("handleSubmit catches slash-command failures and App holds no lastUserPrompt state", async () => {
	const { YoopApp } = await import("../dist/ui/app.js");
	const app = new YoopApp();
	const notices = [];
	app.appendNotice = (msg, level) => notices.push([level, msg]);
	app.project = {
		root: TMP_HOME,
		metaDir: path.join(TMP_HOME, ".yoop"),
		configFile: path.join(TMP_HOME, ".yoop", "config.json"),
		themeFile: path.join(TMP_HOME, ".yoop", "theme.md"),
		config: { name: "demo", mainPrompt: null, modules: null },
		theme: "",
	};
	app.startSessionForProject = async () => {
		throw new Error("Session header is missing");
	};
	await app.handleSubmit("/new");
	assert.equal(notices.length, 1);
	assert.equal(notices[0][0], "err");
	assert.match(notices[0][1], /Session header is missing/);
	assert.equal("lastUserPrompt" in app, false, "retry target must be derived from the current session, not App state");
});

test.after(() => {
	fs.rmSync(TMP_HOME, { recursive: true, force: true });
	fs.rmSync(TMP_PI, { recursive: true, force: true });
});
