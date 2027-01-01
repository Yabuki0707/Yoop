import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const piBridgeUrl = pathToFileURL(fileURLToPath(new URL("../dist/agent/pi-bridge.js", import.meta.url))).href;
const SUPPORTED_PI_VERSION = JSON.parse(fs.readFileSync(path.resolve("package.json"), "utf8")).piEngine.install;

function makeFakePiDir(name) {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), `yoop-test-${name}-`));
	fs.mkdirSync(path.join(dir, "dist"), { recursive: true });
	fs.writeFileSync(path.join(dir, "dist", "index.js"), "export {};\n");
	fs.writeFileSync(
		path.join(dir, "package.json"),
		JSON.stringify({ name: "@earendil-works/pi-coding-agent", version: SUPPORTED_PI_VERSION }),
	);
	return dir;
}

function makeAppDataWithPi(root) {
	const appData = path.join(root, "appdata");
	const piDir = path.join(appData, "npm", "node_modules", "@earendil-works", "pi-coding-agent");
	fs.mkdirSync(path.join(piDir, "dist"), { recursive: true });
	fs.writeFileSync(path.join(piDir, "dist", "index.js"), "export {};\n");
	fs.writeFileSync(
		path.join(piDir, "package.json"),
		JSON.stringify({ name: "@earendil-works/pi-coding-agent", version: SUPPORTED_PI_VERSION }),
	);
	return { appData, piDir };
}

function makeFakeNpmBin(root, markerFile, fakePrefix) {
	const binDir = path.join(root, "bin");
	fs.mkdirSync(binDir, { recursive: true });
	if (process.platform === "win32") {
		fs.writeFileSync(
			path.join(binDir, "npm.cmd"),
			`@echo off\r\necho spawned>"${markerFile}"\r\necho ${fakePrefix}\r\n`,
			"utf8",
		);
	} else {
		const npm = path.join(binDir, "npm");
		fs.writeFileSync(npm, `#!/bin/sh\necho spawned > "${markerFile}"\necho "${fakePrefix}"\n`, "utf8");
		fs.chmodSync(npm, 0o755);
	}
	return binDir;
}

test("Pi dir resolution prefers filesystem candidates (no npm spawn) and caches the result", () => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-perf01-"));
	try {
		const { appData, piDir } = makeAppDataWithPi(root);
		const marker = path.join(root, "npm-spawned.txt");
		const fakePrefix = makeFakePiDir("spawned");
		const binDir = makeFakeNpmBin(root, marker, fakePrefix);
		const baseEnv = { ...process.env, APPDATA: appData, PATH: binDir };
		delete baseEnv.YOOP_PI_DIR;

		// 1) Filesystem candidate exists -> must not spawn npm at all
		const first = execFileSync(
			process.execPath,
			["--input-type=module", "-e", `const m = await import(${JSON.stringify(piBridgeUrl)}); console.log(m.resolvePiDir());`],
			{ env: baseEnv, encoding: "utf8" },
		).trim();
		assert.equal(first, piDir);
		assert.equal(fs.existsSync(marker), false, "npm must not be spawned when a filesystem candidate exists");

		// 2) Resolved dir is memoized even if env changes afterwards
		const fakeEnvPi = makeFakePiDir("env");
		const secondRoot = makeFakePiDir("appdata2");
		const { appData: appData2 } = makeAppDataWithPi(secondRoot);
		const script = [
			`const m = await import(${JSON.stringify(piBridgeUrl)});`,
			"const a = m.resolvePiDir();",
			"delete process.env.YOOP_PI_DIR;",
			"const b = m.resolvePiDir();",
			"console.log(a);",
			"console.log(b);",
		].join("\n");
		const out = execFileSync(process.execPath, ["--input-type=module", "-e", script], {
			env: { ...baseEnv, APPDATA: appData2, YOOP_PI_DIR: fakeEnvPi },
			encoding: "utf8",
		}).trim().split(/\r?\n/);
		assert.deepEqual(out, [fakeEnvPi, fakeEnvPi], "second call must reuse the cached resolution");
	} finally {
		fs.rmSync(root, { recursive: true, force: true });
	}
});
