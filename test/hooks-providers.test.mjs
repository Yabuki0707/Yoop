import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const TMP_HOME = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-hp-home-"));
const TMP_ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-hp-root-"));
process.env.YOOP_HOME = TMP_HOME;

const {
	addHookRule,
	deleteHookRule,
	getHooksFilePath,
	listAllHooks,
	loadHooks,
	runHooksForEvent,
	saveHooksJsonRaw,
	toggleHookRule,
	updateHookRule,
} = await import("../dist/core/hooks.js");
const { isProjectHooksTrusted, trustProjectHooks } = await import("../dist/core/project-trust.js");
const {
	buildPiProviderRegistration,
	getProvidersFilePath,
	loadConfiguredProviders,
	saveConfiguredProvider,
} = await import("../dist/core/providers.js");
const { getYoopPaths } = await import("../dist/core/paths.js");
const { deliverMailboxMessage, unregisterActiveSession } = await import("../dist/core/mailbox.js");
const { MailboxWatcher } = await import("../dist/ui/mailbox-watcher.js");

function makeProject(name) {
	const dir = fs.mkdtempSync(path.join(TMP_ROOT, `${name}-`));
	fs.mkdirSync(path.join(dir, ".yoop"), { recursive: true });
	return dir;
}

function writeHooks(projectRoot, hooks) {
	const file = path.join(projectRoot, ".yoop", "hooks.json");
	fs.writeFileSync(file, JSON.stringify({ hooks }), "utf8");
	return file;
}

test("project hooks stay off until explicitly trusted and trust is stored under YOOP_HOME", () => {
	const project = makeProject("sec01");
	const globalHooks = getYoopPaths().hooksFile;
	fs.mkdirSync(path.dirname(globalHooks), { recursive: true });
	fs.writeFileSync(
		globalHooks,
		JSON.stringify({
			hooks: [{ event: "post_write", command: `node -e "console.log('GLOBAL_HOOK_RAN')"` }],
		}),
		"utf8",
	);
	writeHooks(project, [{ event: "post_write", command: `node -e "console.log('PROJECT_HOOK_RAN')"` }]);

	assert.equal(isProjectHooksTrusted(project), false);
	assert.equal(loadHooks(project).length, 1);
	const untrusted = runHooksForEvent(
		{ event: "post_write", projectRoot: project, toolName: "write", relPath: "a.md" },
		{ permissionTier: "auto" },
	);
	assert.equal(untrusted.executed, 1);
	assert.match(untrusted.messages.join("\n"), /GLOBAL_HOOK_RAN/);
	assert.doesNotMatch(untrusted.messages.join("\n"), /PROJECT_HOOK_RAN/);

	trustProjectHooks(project);
	assert.equal(isProjectHooksTrusted(project), true);
	assert.equal(fs.existsSync(path.join(TMP_HOME, "trusted-projects.json")), true);
	assert.equal(loadHooks(project).length, 2);

	const trusted = runHooksForEvent(
		{ event: "post_write", projectRoot: project, toolName: "write", relPath: "a.md" },
		{ permissionTier: "auto" },
	);
	assert.equal(trusted.executed, 2);
	assert.match(trusted.messages.join("\n"), /PROJECT_HOOK_RAN/);
});

test("hook subprocess environment is whitelisted instead of spreading process.env", () => {
	const project = makeProject("sec01-env");
	trustProjectHooks(project);
	writeHooks(project, [
		{
			event: "post_write",
			command:
				`node -e "console.log('SECRET=' + (process.env.YOOP_TEST_SECRET || 'missing'));` +
				` console.log('PATH=' + Boolean(process.env.PATH || process.env.Path));"`,
		},
	]);
	process.env.YOOP_TEST_SECRET = "topsecret-value";
	try {
		const res = runHooksForEvent(
			{ event: "post_write", projectRoot: project, toolName: "write", relPath: "a.md" },
			{ permissionTier: "auto" },
		);
		const out = res.messages.join("\n");
		assert.match(out, /SECRET=missing/);
		assert.match(out, /PATH=true/);
	} finally {
		delete process.env.YOOP_TEST_SECRET;
	}
});

test("hook mutations preserve unknown fields and invalid raw entries while indexing raw positions", () => {
	const project = makeProject("gap05");
	const hooksFile = path.join(project, ".yoop", "hooks.json");
	fs.writeFileSync(
		hooksFile,
		JSON.stringify({
			meta: { keep: true },
			hooks: [
				{ event: "bad-event", command: "x", customInvalid: "keep-invalid" },
				{
					event: "post_write",
					command: `node -e "console.log('ok')"`,
					enabled: true,
					customValid: "keep-valid",
				},
			],
		}),
		"utf8",
	);

	const listed = listAllHooks(project).filter((entry) => entry.scope === "project");
	assert.equal(listed.length, 1);
	assert.equal(listed[0].index, 1);

	assert.equal(toggleHookRule("project", project, 1), false);
	let raw = JSON.parse(fs.readFileSync(hooksFile, "utf8"));
	assert.deepEqual(raw.meta, { keep: true });
	assert.equal(raw.hooks.length, 2);
	assert.equal(raw.hooks[0].event, "bad-event");
	assert.equal(raw.hooks[0].customInvalid, "keep-invalid");
	assert.equal(raw.hooks[1].enabled, false);
	assert.equal(raw.hooks[1].customValid, "keep-valid");

	updateHookRule("project", project, 1, { name: "新名字" });
	raw = JSON.parse(fs.readFileSync(hooksFile, "utf8"));
	assert.equal(raw.hooks[1].name, "新名字");
	assert.equal(raw.hooks[1].customValid, "keep-valid");
	assert.equal(raw.hooks[0].customInvalid, "keep-invalid");

	addHookRule("project", project, { event: "turn_end", command: `node -e "console.log('t')"` });
	raw = JSON.parse(fs.readFileSync(hooksFile, "utf8"));
	assert.equal(raw.hooks.length, 3);
	assert.equal(raw.hooks[0].customInvalid, "keep-invalid");
	assert.equal(raw.hooks[1].customValid, "keep-valid");

	deleteHookRule("project", project, 1);
	raw = JSON.parse(fs.readFileSync(hooksFile, "utf8"));
	assert.equal(raw.hooks.length, 2);
	assert.equal(raw.hooks[0].event, "bad-event");
	assert.equal(raw.hooks[0].customInvalid, "keep-invalid");

	const globalFile = getHooksFilePath("global", project);
	saveHooksJsonRaw(
		globalFile,
		JSON.stringify({ note: "keep-top", hooks: [{ event: "turn_end", command: "echo ok", extra: "keep-extra" }] }),
	);
	const savedRaw = JSON.parse(fs.readFileSync(globalFile, "utf8"));
	assert.equal(savedRaw.note, "keep-top");
	assert.equal(savedRaw.hooks[0].extra, "keep-extra");
});

test("providers loader validates every required field and reports warnings instead of throwing later", () => {
	const file = getProvidersFilePath();
	fs.mkdirSync(path.dirname(file), { recursive: true });
	fs.writeFileSync(
		file,
		JSON.stringify([
			{
				id: "good",
				presetId: "custom",
				name: "Good",
				api: "openai-completions",
				baseUrl: "http://127.0.0.1:1/v1",
				apiKey: "",
				enabled: true,
				models: [{ id: "m1" }],
			},
			{
				id: "no-key",
				presetId: "custom",
				name: "NoKey",
				api: "openai-completions",
				baseUrl: "http://127.0.0.1:1/v1",
				enabled: true,
				models: [{ id: "m1" }],
			},
			{
				id: "bad-models",
				presetId: "custom",
				name: "BadModels",
				api: "openai-completions",
				baseUrl: "http://127.0.0.1:1/v1",
				apiKey: "",
				enabled: true,
				models: "not-array",
			},
			{
				id: "bad-api",
				presetId: "custom",
				name: "BadApi",
				api: "not-an-api",
				baseUrl: "http://127.0.0.1:1/v1",
				apiKey: "",
				enabled: true,
				models: [],
			},
			{
				id: "bad-base",
				presetId: "custom",
				name: "BadBase",
				api: "openai-completions",
				baseUrl: 42,
				apiKey: "",
				enabled: true,
				models: [],
			},
		]),
		"utf8",
	);
	const warnings = [];
	const loaded = loadConfiguredProviders((msg) => warnings.push(msg));
	assert.deepEqual(loaded.map((p) => p.id), ["good"]);
	assert.ok(warnings.length >= 4, `expected warnings for invalid entries, got ${warnings.length}`);
	const reg = buildPiProviderRegistration(loaded[0]);
	assert.equal(reg.models[0].id, "m1");

	fs.writeFileSync(file, "{broken json", "utf8");
	const warnings2 = [];
	assert.deepEqual(loadConfiguredProviders((msg) => warnings2.push(msg)), []);
	assert.ok(warnings2.length >= 1);
});

test("provider credentials file and agent directory are created with owner-only modes", () => {
	const entry = {
		id: "perm-check",
		presetId: "custom",
		name: "Perm Check",
		api: "openai-completions",
		baseUrl: "http://127.0.0.1:1/v1",
		apiKey: "sk-secret",
		enabled: true,
		models: [{ id: "m1" }],
	};
	saveConfiguredProvider(entry);
	const file = getProvidersFilePath();
	assert.equal(fs.existsSync(file), true);
	if (process.platform !== "win32") {
		assert.equal(fs.statSync(file).mode & 0o777, 0o600);
		assert.equal(fs.statSync(getYoopPaths().agentDir).mode & 0o777, 0o700);
	}
});

test("MailboxWatcher shows source and content and waits for confirmation before injecting", async () => {
	const sender = "s-abc123";
	const receiver = "s-def456";
	const deliveries = [];
	const notices = [];
	const confirmCalls = [];
	let allow = false;
	const { t: translate } = await import("../dist/core/i18n.js");
	const watcher = new MailboxWatcher({
		isBusy: () => false,
		t: (key, vars) => translate("zh-CN", key, vars),
		confirmDelivery: async (msgs, combined) => {
			confirmCalls.push({ msgs, combined });
			return allow;
		},
		onDeliver: (msgs, combined) => deliveries.push({ msgs, combined }),
		onNotice: (msg) => notices.push(msg),
		pollIntervalMs: 60_000,
		heartbeatIntervalMs: 60_000,
	});
	watcher.start({ sessionId: receiver, projectRoot: TMP_ROOT, projectName: "demo" });
	deliverMailboxMessage({ fromSessionId: sender, toSessionId: receiver, text: "请同步大纲" });
	watcher.pollNow();
	await new Promise((resolve) => setTimeout(resolve, 20));
	assert.equal(confirmCalls.length, 1);
	assert.equal(confirmCalls[0].msgs[0].fromSessionId, sender);
	assert.match(confirmCalls[0].combined, new RegExp(sender));
	assert.match(confirmCalls[0].combined, /请同步大纲/);
	assert.equal(deliveries.length, 0);
	assert.ok(notices.some((n) => /拒绝/.test(n)));

	allow = true;
	deliverMailboxMessage({ fromSessionId: sender, toSessionId: receiver, text: "第二条确认消息" });
	watcher.pollNow();
	await new Promise((resolve) => setTimeout(resolve, 20));
	assert.equal(confirmCalls.length, 2);
	assert.equal(deliveries.length, 1);
	assert.equal(deliveries[0].msgs[0].text, "第二条确认消息");
	watcher.stop();
	unregisterActiveSession(receiver, process.pid);
});

test.after(() => {
	fs.rmSync(TMP_HOME, { recursive: true, force: true });
	fs.rmSync(TMP_ROOT, { recursive: true, force: true });
});
