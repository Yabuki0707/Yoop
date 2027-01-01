import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const TMP_HOME = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-home-"));
const TMP_ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-root-"));
process.env.YOOP_HOME = TMP_HOME;

const { shortPath } = await import("../dist/ui/theme.js");
const { openExternalEditorSync } = await import("../dist/ui/editor-launch.js");
const { editPromptFileModal } = await import("../dist/ui/overlay-modals.js");
const spawnTerminalMod = await import("../dist/ui/spawn-terminal.js");
const { trustProjectHooks } = await import("../dist/core/project-trust.js");
const { runHooksForEvent } = await import("../dist/core/hooks.js");

function makeDir(name) {
	return fs.mkdtempSync(path.join(TMP_ROOT, `${name}-`));
}

function writeRecorder(dir) {
	const recorder = path.join(dir, "recorder.mjs");
	fs.writeFileSync(
		recorder,
		'import fs from "node:fs";\nfs.writeFileSync(process.env.REC_OUT, JSON.stringify(process.argv.slice(2)));\n',
		"utf8",
	);
	return recorder;
}

test("shortPath only abbreviates paths inside home directory", () => {
	const prevUser = process.env.USERPROFILE;
	const prevHome = process.env.HOME;
	const home = process.platform === "win32" ? "C:\\Users\\Ann" : "/home/ann";
	process.env.USERPROFILE = home;
	process.env.HOME = home;
	try {
		assert.equal(shortPath(`${home}${path.sep}book${path.sep}ch1.md`), `~${path.sep}book${path.sep}ch1.md`);
		assert.equal(shortPath(home), "~");
		assert.equal(shortPath(`${home}a${path.sep}book.md`), `${home}a${path.sep}book.md`);
		assert.equal(shortPath(home + path.sep), `~${path.sep}`);
		if (process.platform === "win32") {
			assert.equal(shortPath(`${home.toLowerCase()}\\Book\\ch1.md`), "~\\Book\\ch1.md");
		}
		process.env.USERPROFILE = home + path.sep;
		process.env.HOME = home + path.sep;
		assert.equal(shortPath(`${home}${path.sep}book.md`), `~${path.sep}book.md`);
	} finally {
		if (prevUser === undefined) delete process.env.USERPROFILE;
		else process.env.USERPROFILE = prevUser;
		if (prevHome === undefined) delete process.env.HOME;
		else process.env.HOME = prevHome;
	}
});

test("external editor launch failures are reported instead of treated as success", () => {
	const file = path.join(makeDir("bug09"), "note.md");
	fs.writeFileSync(file, "hello", "utf8");

	const missing = openExternalEditorSync(file, `definitely-not-exist-yoop-editor-${process.pid}`, null);
	assert.equal(missing.ok, false);
	assert.ok(missing.error);

	const nonzero = openExternalEditorSync(file, `"${process.execPath}" -e "process.exit(7)"`, null);
	assert.equal(nonzero.ok, false);
	assert.match(String(nonzero.error), /7/);

	const ok = openExternalEditorSync(file, `"${process.execPath}" -e "process.exit(0)"`, null);
	assert.equal(ok.ok, true, ok.error);
});

test("Windows editor launch does not let file paths reach a shell", () => {
	if (process.platform !== "win32") return;
	const dir = makeDir("sec10");
	const recorder = writeRecorder(dir);
	const outFile = path.join(dir, "rec-out.json");
	const marker = `pwned-marker-${process.pid}`;
	const evilPath = path.join(dir, `book & mkdir ${marker} & 1.md`);
	fs.writeFileSync(evilPath, "x", "utf8");
	const prevCwd = process.cwd();
	const prevOut = process.env.REC_OUT;
	process.env.REC_OUT = outFile;
	process.chdir(dir);
	try {
		const res = openExternalEditorSync(evilPath, `"${process.execPath}" "${recorder}"`, null);
		assert.equal(res.ok, true, res.error);
		assert.equal(fs.existsSync(path.join(dir, marker)), false, "path injection created a directory");
		assert.deepEqual(JSON.parse(fs.readFileSync(outFile, "utf8")), [evilPath]);
	} finally {
		process.chdir(prevCwd);
		if (prevOut === undefined) delete process.env.REC_OUT;
		else process.env.REC_OUT = prevOut;
	}
});

test("Windows .cmd editors are invoked safely with exact arguments", () => {
	if (process.platform !== "win32") return;
	const dir = makeDir("sec10-cmd");
	const recorder = writeRecorder(dir);
	const wrapper = path.join(dir, "fake-editor.cmd");
	fs.writeFileSync(wrapper, `@echo off\r\n"${process.execPath}" "${recorder}" %*\r\n`, "utf8");
	const outFile = path.join(dir, "rec-out.json");
	const marker = `pwned-marker-${process.pid}`;
	const evilPath = path.join(dir, `book & mkdir ${marker} & 1.md`);
	fs.writeFileSync(evilPath, "x", "utf8");
	const prevCwd = process.cwd();
	const prevOut = process.env.REC_OUT;
	process.env.REC_OUT = outFile;
	process.chdir(dir);
	try {
		const res = openExternalEditorSync(evilPath, `"${wrapper}"`, null);
		assert.equal(res.ok, true, res.error);
		assert.equal(fs.existsSync(path.join(dir, marker)), false, "cmd shim interpolated path unsafely");
		assert.deepEqual(JSON.parse(fs.readFileSync(outFile, "utf8")), [evilPath]);
	} finally {
		process.chdir(prevCwd);
		if (prevOut === undefined) delete process.env.REC_OUT;
		else process.env.REC_OUT = prevOut;
	}
});

test("Windows PowerShell launcher preserves spaced and non-ASCII arguments", async () => {
	if (process.platform !== "win32") return;
	const dir = makeDir("bug08");
	const recorder = writeRecorder(dir);
	const outFile = path.join(dir, "out.json");
	const args = [recorder, "--project", "C:/My Novels/Book 1", "中文 空格 & 符号"];
	const script = spawnTerminalMod.buildWindowsPowerShellScript(process.execPath, args, dir);
	assert.ok(script.includes("-PassThru"));
	assert.ok(!script.includes("@("));
	const res = spawnSync("powershell.exe", ["-NoProfile", "-Command", script], {
		env: { ...process.env, REC_OUT: outFile },
		encoding: "utf8",
	});
	assert.equal(res.status, 0, res.stderr);
	for (let i = 0; i < 50 && !fs.existsSync(outFile); i++) {
		await new Promise((resolve) => setTimeout(resolve, 100));
	}
	assert.deepEqual(JSON.parse(fs.readFileSync(outFile, "utf8")), args.slice(1));

	const bad = spawnSync(
		"powershell.exe",
		["-NoProfile", "-Command", spawnTerminalMod.buildWindowsPowerShellScript(path.join(dir, "missing.exe"), [], dir)],
		{ encoding: "utf8" },
	);
	assert.notEqual(bad.status, 0);
});

test("spawnDetached resolves spawn errors instead of emitting uncaught exceptions", async () => {
	assert.equal(typeof spawnTerminalMod.spawnDetached, "function");
	const bad = await spawnTerminalMod.spawnDetached(`definitely-not-exist-yoop-${process.pid}`, [], TMP_ROOT);
	assert.equal(bad.ok, false);
	assert.ok(bad.error);
	const good = await spawnTerminalMod.spawnDetached(process.execPath, ["-e", "process.exit(0)"], TMP_ROOT);
	assert.equal(good.ok, true);
});

test("fallback command carries --prompt-file when initial prompt exists", async () => {
	const projectRoot = makeDir("gap09-proj");
	const sessionFile = path.join(TMP_ROOT, "gap09-session.jsonl");
	const fbNo = spawnTerminalMod.buildFallbackCommand({ projectRoot, sessionFile });
	assert.ok(!fbNo.includes("--prompt-file"));
	const fbWith = spawnTerminalMod.buildFallbackCommand(
		{ projectRoot, sessionFile },
		path.join(TMP_HOME, "tmp", "prompt.txt"),
	);
	assert.match(fbWith, /--prompt-file ".*prompt\.txt"/);

	const prevPath = process.env.PATH;
	const prevDescriptor = Object.getOwnPropertyDescriptor(process, "platform");
	Object.defineProperty(process, "platform", { value: "linux", configurable: true });
	process.env.PATH = "";
	try {
		const res = await spawnTerminalMod.spawnYoopTerminal({
			projectRoot,
			sessionFile,
			initialPrompt: "请续写下一章",
			t: (k) => k,
		});
		assert.equal(res.ok, false);
		const match = res.fallbackCommand.match(/--prompt-file "([^"]+)"/);
		assert.ok(match, res.fallbackCommand);
		assert.equal(fs.readFileSync(match[1], "utf8"), "请续写下一章");
		fs.rmSync(match[1], { force: true });
	} finally {
		if (prevDescriptor) Object.defineProperty(process, "platform", prevDescriptor);
		process.env.PATH = prevPath;
	}
});

test("external editor edits a temp copy and keeps original intact on invalid JSON", async () => {
	const dir = makeDir("blin09");
	const editor = path.join(dir, "fake-editor.mjs");
	fs.writeFileSync(
		editor,
		'import fs from "node:fs";\nconst file = process.argv[2];\nif (process.env.FAKE_EDITOR_MODE === "fail") process.exit(3);\nfs.writeFileSync(file, process.env.FAKE_EDITOR_CONTENT ?? "", "utf8");\n',
		"utf8",
	);
	const filePath = path.join(dir, "identity.json");
	const original = JSON.stringify({ content: "original" });
	fs.writeFileSync(filePath, original, "utf8");
	let saveCalls = 0;
	const saveFn = (next) => {
		saveCalls++;
		try {
			const parsed = JSON.parse(next);
			if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return false;
			fs.writeFileSync(filePath, next, "utf8");
			return true;
		} catch {
			return false;
		}
	};
	const notices = [];
	const host = {
		tuiLib: {},
		tui: { start() {}, requestRender() {} },
		terminal: null,
		t: (key) => key,
		getExternalEditor: () => `"${process.execPath}" "${editor}"`,
		appendNotice: (msg, level) => notices.push({ msg, level }),
		openOverlay: () => ({ close() {} }),
		selectMenu: async () => "external",
	};
	const prevMode = process.env.FAKE_EDITOR_MODE;
	const prevContent = process.env.FAKE_EDITOR_CONTENT;
	try {
		process.env.FAKE_EDITOR_MODE = "write";
		process.env.FAKE_EDITOR_CONTENT = "{broken";
		const okInvalid = await editPromptFileModal(host, "title", filePath, original, saveFn);
		assert.equal(okInvalid, false);
		assert.equal(fs.readFileSync(filePath, "utf8"), original);
		assert.equal(saveCalls, 1);

		const updated = JSON.stringify({ content: "updated" });
		process.env.FAKE_EDITOR_CONTENT = updated;
		const okValid = await editPromptFileModal(host, "title", filePath, original, saveFn);
		assert.equal(okValid, true);
		assert.equal(fs.readFileSync(filePath, "utf8"), updated);

		process.env.FAKE_EDITOR_MODE = "fail";
		const callsBefore = saveCalls;
		const okEditorFailed = await editPromptFileModal(host, "title", filePath, updated, saveFn);
		assert.equal(okEditorFailed, false);
		assert.equal(saveCalls, callsBefore);
		assert.equal(fs.readFileSync(filePath, "utf8"), updated);
	} finally {
		if (prevMode === undefined) delete process.env.FAKE_EDITOR_MODE;
		else process.env.FAKE_EDITOR_MODE = prevMode;
		if (prevContent === undefined) delete process.env.FAKE_EDITOR_CONTENT;
		else process.env.FAKE_EDITOR_CONTENT = prevContent;
	}
});

test("corrupt core JSON files produce visible config warnings", async () => {
	const mod = await import("../dist/core/config-warnings.js");
	const home = makeDir("cfg-warn");
	const prevHome = process.env.YOOP_HOME;
	process.env.YOOP_HOME = home;
	try {
		fs.mkdirSync(path.join(home, "prompts"), { recursive: true });
		fs.writeFileSync(path.join(home, "prompts", "identity.json"), "{broken", "utf8");
		fs.writeFileSync(path.join(home, "hooks.json"), JSON.stringify({ hooks: "nope" }), "utf8");
		const warnings = mod.collectConfigWarnings();
		assert.ok(warnings.some((w) => w.includes("identity.json")), warnings.join("\n"));
		assert.ok(warnings.some((w) => w.includes("hooks.json")), warnings.join("\n"));

		fs.writeFileSync(path.join(home, "prompts", "identity.json"), JSON.stringify({ content: "ok" }), "utf8");
		fs.writeFileSync(path.join(home, "hooks.json"), JSON.stringify({ hooks: [] }), "utf8");
		assert.deepEqual(mod.collectConfigWarnings(), []);
	} finally {
		process.env.YOOP_HOME = prevHome;
	}
});

test("corrupt hooks.json yields a visible warning when hooks run", () => {
	const project = makeDir("bad-hooks");
	fs.mkdirSync(path.join(project, ".yoop"), { recursive: true });
	trustProjectHooks(project);
	fs.writeFileSync(path.join(project, ".yoop", "hooks.json"), "{broken", "utf8");
	const res = runHooksForEvent({ event: "turn_end", projectRoot: project });
	assert.ok(
		res.messages.some((m) => m.includes("hooks.json")),
		JSON.stringify(res),
	);
});
