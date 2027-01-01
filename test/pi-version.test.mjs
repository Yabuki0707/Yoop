import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(".");
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
const piBridgeUrl = pathToFileURL(fileURLToPath(new URL("../dist/agent/pi-bridge.js", import.meta.url))).href;
const piVersionUrl = pathToFileURL(fileURLToPath(new URL("../dist/agent/pi-version.js", import.meta.url))).href;

const {
	assertSupportedPiVersion,
	comparePiVersions,
	loadPiEnginePolicy,
	readInstalledPiVersion,
	satisfiesPiRange,
} = await import(piVersionUrl);

function makeFakePi(version, name = "fake") {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), `yoop-test-pi-${name}-`));
	fs.mkdirSync(path.join(dir, "dist"), { recursive: true });
	fs.writeFileSync(path.join(dir, "dist", "index.js"), "export {};\n");
	if (version !== undefined) {
		fs.writeFileSync(
			path.join(dir, "package.json"),
			JSON.stringify({ name: "@earendil-works/pi-coding-agent", version }),
		);
	}
	return dir;
}

test("package.json declares the supported Pi range and pinned install version", () => {
	const policy = loadPiEnginePolicy();
	assert.equal(policy.install, pkg.piEngine.install);
	assert.equal(policy.supported, pkg.piEngine.supported);
	assert.equal(satisfiesPiRange(policy.install, policy.supported), true);
});

test("satisfiesPiRange handles bounded ranges and rejects malformed input", () => {
	assert.equal(satisfiesPiRange("1.5.0", ">=1.5.0 <1.6.0"), true);
	assert.equal(satisfiesPiRange("1.5.9", ">=1.5.0 <1.6.0"), true);
	assert.equal(satisfiesPiRange("1.6.0", ">=1.5.0 <1.6.0"), false);
	assert.equal(satisfiesPiRange("1.4.9", ">=1.5.0 <1.6.0"), false);
	assert.equal(satisfiesPiRange("v1.5.0", ">=1.5.0 <=1.5.0"), true);
	assert.equal(comparePiVersions("1.5.0", "1.5.0"), 0);
	assert.equal(comparePiVersions("1.6.0", "1.5.9"), 1);
	assert.throws(() => satisfiesPiRange("1.5", ">=1.5.0"), /无效的 Pi 版本号/);
	assert.throws(() => satisfiesPiRange("1.5.0", "^1.5.0"), /无效的 Pi 版本区间/);
	assert.throws(() => satisfiesPiRange("1.5.0", "   "), /不能为空/);
});

test("assertSupportedPiVersion accepts the supported range and rejects mismatch/missing metadata", () => {
	const okDir = makeFakePi("1.5.0", "ok");
	const oldDir = makeFakePi("1.4.0", "old");
	const nextDir = makeFakePi("1.6.0", "next");
	const bareDir = makeFakePi(undefined, "bare");
	try {
		assert.equal(readInstalledPiVersion(okDir), "1.5.0");
		assert.equal(assertSupportedPiVersion(okDir), "1.5.0");
		assert.throws(() => assertSupportedPiVersion(oldDir), /1\.4\.0 不在受支持区间/);
		assert.throws(() => assertSupportedPiVersion(nextDir), /1\.6\.0 不在受支持区间/);
		assert.throws(() => assertSupportedPiVersion(nextDir), /npm install -g @earendil-works\/pi-coding-agent@1\.5\.0/);
		assert.throws(() => assertSupportedPiVersion(bareDir), /缺少 package\.json/);
	} finally {
		for (const dir of [okDir, oldDir, nextDir, bareDir]) fs.rmSync(dir, { recursive: true, force: true });
	}
});

test("resolvePiDir fails fast with a clear error when the installed Pi version is unsupported", () => {
	const oldDir = makeFakePi("1.4.0", "resolve-old");
	const okDir = makeFakePi("1.5.0", "resolve-ok");
	try {
		const env = { ...process.env, YOOP_PI_DIR: oldDir };
		const failed = execFileSync(
			process.execPath,
			[
				"--input-type=module",
				"-e",
				`try { const m = await import(${JSON.stringify(piBridgeUrl)}); console.log("OK:" + m.resolvePiDir()); } catch (err) { console.log("ERR:" + err.message); }`,
			],
			{ env, encoding: "utf8" },
		).trim();
		assert.match(failed, /^ERR:.*1\.4\.0 不在受支持区间/s);

		const passed = execFileSync(
			process.execPath,
			["--input-type=module", "-e", `const m = await import(${JSON.stringify(piBridgeUrl)}); console.log(m.resolvePiDir());`],
			{ env: { ...process.env, YOOP_PI_DIR: okDir }, encoding: "utf8" },
		).trim();
		assert.equal(passed, okDir);
	} finally {
		for (const dir of [oldDir, okDir]) fs.rmSync(dir, { recursive: true, force: true });
	}
});

test("real installed Pi/TUI packages satisfy the policy and expose the bridge surface", async () => {
	const bridge = await import(piBridgeUrl);
	const piDir = bridge.resolvePiDir();
	assert.equal(satisfiesPiRange(readInstalledPiVersion(piDir), pkg.piEngine.supported), true);
	const pi = await bridge.loadPi();
	for (const key of ["ModelRuntime", "DefaultResourceLoader", "SettingsManager", "SessionManager", "createAgentSession"]) {
		assert.equal(typeof pi[key], "function", `Pi module must expose ${key}`);
	}
	assert.equal(typeof pi.ModelRuntime.create, "function");
	assert.equal(typeof pi.SettingsManager.inMemory, "function");
	assert.equal(typeof pi.SessionManager.inMemory, "function");
	const tui = await bridge.loadTui();
	for (const key of ["TuiAltScreen", "ProcessTerminal", "Container", "Box", "Text", "Editor", "matchesKey"]) {
		assert.ok(key in tui, `pi-tui must expose ${key}`);
	}
});
