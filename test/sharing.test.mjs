import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const TMP_HOME = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-share-home-"));
const TMP_ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-share-root-"));
process.env.YOOP_HOME = TMP_HOME;

const { updateGlobalSettings, loadGlobalSettings, recordRecentProject, loadRecentProjects, getYoopPaths } = await import(
	"../dist/core/paths.js"
);
const { initYoopProject, loadProject, patchProjectConfig, getProjectConfigFile } = await import("../dist/core/project.js");
const {
	MAX_SESSION_INDEX_ENTRIES,
	buildSessionIdByFileMap,
	registerSessionInIndex,
	normalizeSessionFilePath,
} = await import("../dist/core/session-id.js");
const { readYoopSessionIdFromFile } = await import("../dist/agent/session-fork.js");
const { loadConfiguredProviders, saveConfiguredProvider, getProvidersFilePath } = await import("../dist/core/providers.js");
const { addHookRule, listAllHooks } = await import("../dist/core/hooks.js");
const { withFileLock } = await import("../dist/core/file-lock.js");

const LOCK_URL = new URL("../dist/core/file-lock.js", import.meta.url).href;
const SESSION_ID_URL = new URL("../dist/core/session-id.js", import.meta.url).href;
const PATHS_URL = new URL("../dist/core/paths.js", import.meta.url).href;
const PROVIDERS_URL = new URL("../dist/core/providers.js", import.meta.url).href;
const HOOKS_URL = new URL("../dist/core/hooks.js", import.meta.url).href;

function writeWorker(name, body) {
	const file = path.join(TMP_ROOT, `${name}.mjs`);
	fs.writeFileSync(file, body, "utf8");
	return file;
}

function spawnWorker(script, args) {
	return new Promise((resolve, reject) => {
		const child = spawn(process.execPath, [script, ...args], {
			env: { ...process.env, YOOP_HOME: TMP_HOME },
			stdio: ["ignore", "pipe", "pipe"],
		});
		let stderr = "";
		child.stderr.on("data", (d) => {
			stderr += String(d);
		});
		child.on("error", reject);
		child.on("exit", (code) => {
			if (code === 0) resolve();
			else reject(new Error(`worker ${path.basename(script)} exited ${code}: ${stderr}`));
		});
	});
}

function barrierPrelude() {
	return `
import fs from "node:fs";
const startFile = process.argv[2];
const readyFile = process.argv[3];
fs.writeFileSync(readyFile, "1", "utf8");
const deadline = Date.now() + 8000;
while (!fs.existsSync(startFile)) {
	if (Date.now() > deadline) process.exit(2);
	Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5);
}
`;
}

async function runBarrierWorkers(count, script, extraArgsFor) {
	const dir = fs.mkdtempSync(path.join(TMP_ROOT, "barrier-"));
	const startFile = path.join(dir, "go");
	const readyFiles = Array.from({ length: count }, (_, i) => path.join(dir, `ready-${i}`));
	const running = readyFiles.map((ready, i) => spawnWorker(script, [startFile, ready, ...extraArgsFor(i)]));
	const deadline = Date.now() + 10_000;
	while (!readyFiles.every((f) => fs.existsSync(f))) {
		if (Date.now() > deadline) throw new Error("workers did not reach barrier");
		await new Promise((resolve) => setTimeout(resolve, 10));
	}
	fs.writeFileSync(startFile, "go", "utf8");
	await Promise.all(running);
}

test("withFileLock serializes cross-process read-modify-write updates", async () => {
	const counter = path.join(TMP_ROOT, "lock-counter.txt");
	fs.writeFileSync(counter, "0", "utf8");
	const script = writeWorker(
		"lock-worker",
		`import { withFileLock } from ${JSON.stringify(LOCK_URL)};
${barrierPrelude()}
const file = process.argv[4];
const iterations = Number(process.argv[5]);
for (let i = 0; i < iterations; i++) {
	withFileLock(file, () => {
		let n = 0;
		try { n = Number(fs.readFileSync(file, "utf8")) || 0; } catch {}
		Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 4);
		fs.writeFileSync(file, String(n + 1), "utf8");
	});
}
`,
	);
	await runBarrierWorkers(3, script, () => [counter, "8"]);
	assert.equal(fs.readFileSync(counter, "utf8"), "24");
	assert.equal(fs.existsSync(`${counter}.lock`), false);
});

test("concurrent session index registrations are all preserved", async () => {
	const script = writeWorker(
		"session-index-worker",
		`import { registerSessionInIndex } from ${JSON.stringify(SESSION_ID_URL)};
${barrierPrelude()}
const prefix = process.argv[4];
for (let i = 0; i < 20; i++) {
	registerSessionInIndex({ sessionId: \`s-\${prefix}\${String(i).padStart(2, "0")}\`, projectRoot: process.cwd() });
}
`,
	);
	await runBarrierWorkers(3, script, (i) => [`w${i}a`]);
	const entries = Object.values(JSON.parse(fs.readFileSync(getYoopPaths().sessionIndexFile, "utf8")));
	for (let w = 0; w < 3; w++) {
		for (let i = 0; i < 20; i++) {
			const id = `s-w${w}a${String(i).padStart(2, "0")}`;
			assert.ok(entries.some((e) => e.sessionId === id), `missing ${id}`);
		}
	}
});

test("concurrent global settings patches keep every distinct field", async () => {
	const fields = ["defaultModel", "fallbackModel", "subagentModel", "defaultMainPrompt"];
	const script = writeWorker(
		"settings-worker",
		`import { updateGlobalSettings } from ${JSON.stringify(PATHS_URL)};
${barrierPrelude()}
const field = process.argv[4];
for (let i = 0; i < 15; i++) {
	updateGlobalSettings({ [field]: \`\${field}-v\${i}\` });
}
`,
	);
	await runBarrierWorkers(4, script, (i) => [fields[i]]);
	const settings = loadGlobalSettings();
	for (const field of fields) {
		assert.equal(settings[field], `${field}-v14`, `${field} was lost`);
	}
});

test("concurrent recent-project and provider writes do not drop entries", async () => {
	const recentScript = writeWorker(
		"recent-worker",
		`import { recordRecentProject } from ${JSON.stringify(PATHS_URL)};
${barrierPrelude()}
const prefix = process.argv[4];
for (let i = 0; i < 5; i++) {
	const dir = process.argv[5] + "/" + prefix + i;
	fs.mkdirSync(dir + "/.yoop", { recursive: true });
	recordRecentProject(dir);
}
`,
	);
	const recentBase = path.join(TMP_ROOT, "recent").replace(/\\/g, "/");
	await runBarrierWorkers(2, recentScript, (i) => [`r${i}`, recentBase]);
	const recent = loadRecentProjects();
	for (let w = 0; w < 2; w++) {
		for (let i = 0; i < 5; i++) {
			const dir = path.join(TMP_ROOT, "recent", `r${w}${i}`);
			assert.ok(recent.some((p) => path.resolve(p) === path.resolve(dir)), `missing recent ${dir}`);
		}
	}

	const providerScript = writeWorker(
		"provider-worker",
		`import { saveConfiguredProvider } from ${JSON.stringify(PROVIDERS_URL)};
${barrierPrelude()}
const prefix = process.argv[4];
for (let i = 0; i < 4; i++) {
	saveConfiguredProvider({
		id: \`\${prefix}\${i}\`,
		presetId: "custom",
		name: \`\${prefix}\${i}\`,
		api: "openai-completions",
		baseUrl: "http://127.0.0.1:1/v1",
		apiKey: "",
		enabled: true,
		models: [{ id: "m1" }],
	});
}
`,
	);
	await runBarrierWorkers(2, providerScript, (i) => [`p${i}-`]);
	const loaded = loadConfiguredProviders();
	for (let w = 0; w < 2; w++) {
		for (let i = 0; i < 4; i++) {
			assert.ok(loaded.some((p) => p.id === `p${w}-${i}`), `missing provider p${w}-${i}`);
		}
	}
	// clean providers for later assertions
	fs.rmSync(getProvidersFilePath(), { force: true });
});

test("concurrent hook rule additions preserve both rules", async () => {
	const hooksFile = getYoopPaths().hooksFile;
	fs.rmSync(hooksFile, { force: true });
	const script = writeWorker(
		"hooks-worker",
		`import { addHookRule } from ${JSON.stringify(HOOKS_URL)};
${barrierPrelude()}
const name = process.argv[4];
addHookRule("global", null, { name, event: "turn_end", command: "echo " + name });
`,
	);
	await runBarrierWorkers(2, script, (i) => [`rule-${i}`]);
	const entries = listAllHooks(null);
	assert.equal(entries.length, 2);
	assert.ok(entries.some((e) => e.rule.name === "rule-0"));
	assert.ok(entries.some((e) => e.rule.name === "rule-1"));
});

test("global settings patch merges external edits instead of overwriting the snapshot", () => {
	fs.writeFileSync(
		getYoopPaths().settingsFile,
		JSON.stringify({ identityArmorBreak: true, uiLanguage: "ko" }),
		"utf8",
	);
	const next = updateGlobalSettings({ uiLanguage: "ja" });
	assert.equal(next.identityArmorBreak, true);
	assert.equal(next.uiLanguage, "ja");
	assert.equal(loadGlobalSettings().identityArmorBreak, true);
});

test("project config patch replays only target fields over the latest disk config", () => {
	const proj = fs.mkdtempSync(path.join(TMP_ROOT, "patchcfg-"));
	initYoopProject(proj, { name: "配置书" });
	const configFile = getProjectConfigFile(proj);
	const current = JSON.parse(fs.readFileSync(configFile, "utf8"));
	fs.writeFileSync(
		configFile,
		JSON.stringify({
			...current,
			modules: ["hard-ban-words"],
			moduleOptions: { "cot-language": { language: "ja" } },
		}),
		"utf8",
	);
	patchProjectConfig(proj, { mainPrompt: "concise-free" });
	const loaded = loadProject(proj).config;
	assert.equal(loaded.mainPrompt, "concise-free");
	assert.deepEqual(loaded.modules, ["hard-ban-words"]);
	assert.deepEqual(loaded.moduleOptions, { "cot-language": { language: "ja" } });
});

test("sessions index is capped and file lookups can use one preloaded map", () => {
	const { sessionIndexFile } = getYoopPaths();
	const rawIndex = {};
	for (let i = 0; i < 1005; i++) {
		rawIndex[`s-old${String(i).padStart(3, "0")}`] = {
			sessionId: `s-old${String(i).padStart(3, "0")}`,
			sessionFile: path.join(TMP_ROOT, `old-${i}.jsonl`),
			projectRoot: TMP_ROOT,
			createdAt: new Date(2026, 0, 1, 0, 0, i).toISOString(),
		};
	}
	fs.mkdirSync(path.dirname(sessionIndexFile), { recursive: true });
	fs.writeFileSync(sessionIndexFile, JSON.stringify(rawIndex), "utf8");
	registerSessionInIndex({
		sessionId: "s-newest",
		sessionFile: path.join(TMP_ROOT, "newest.jsonl"),
		projectRoot: TMP_ROOT,
	});
	const all = Object.values(JSON.parse(fs.readFileSync(sessionIndexFile, "utf8")));
	assert.ok(MAX_SESSION_INDEX_ENTRIES > 0);
	assert.ok(all.length <= MAX_SESSION_INDEX_ENTRIES, `index length ${all.length}`);
	assert.ok(all.some((e) => e.sessionId === "s-newest"));
	assert.equal(all.some((e) => e.sessionId === "s-old000"), false);

	const freshFile = path.join(TMP_ROOT, "mapped.jsonl");
	registerSessionInIndex({ sessionId: "s-mapped", sessionFile: freshFile, projectRoot: TMP_ROOT });
	const map = buildSessionIdByFileMap();
	assert.equal(map.get(normalizeSessionFilePath(freshFile)), "s-mapped");
	fs.rmSync(sessionIndexFile, { force: true });
	assert.equal(readYoopSessionIdFromFile(freshFile, map), "s-mapped");
});

test("withFileLock direct reentrancy check works on the same file", () => {
	const file = path.join(TMP_ROOT, "direct-lock.json");
	fs.writeFileSync(file, JSON.stringify({ n: 0 }), "utf8");
	const result = withFileLock(file, () => {
		const data = JSON.parse(fs.readFileSync(file, "utf8"));
		data.n += 1;
		fs.writeFileSync(file, JSON.stringify(data), "utf8");
		return data.n;
	});
	assert.equal(result, 1);
	assert.equal(fs.existsSync(`${file}.lock`), false);
});

test.after(() => {
	fs.rmSync(TMP_HOME, { recursive: true, force: true });
	fs.rmSync(TMP_ROOT, { recursive: true, force: true });
});
