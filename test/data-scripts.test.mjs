import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = path.resolve(".");
const GIT_REMINDER = path.join(ROOT, "data", "hook-scripts", "turn-end-git-reminder.mjs");
const NOTIFY = path.join(ROOT, "data", "hook-scripts", "turn-end-notify.mjs");
const SPLIT = path.join(ROOT, "data", "skills", "book-deconstruction", "scripts", "split-chapters.mjs");

function makeDir(prefix) {
	return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function runGitReminder(projectRoot, args = []) {
	const res = spawnSync(process.execPath, [GIT_REMINDER, ...args], {
		cwd: projectRoot,
		input: JSON.stringify({ projectRoot }),
		encoding: "utf8",
	});
	assert.equal(res.status, 0, res.stderr);
	return res.stdout;
}

test("git reminder ignores .yoop metadata and counts Chinese paths", () => {
	const dir = makeDir("yoop-test-git-");
	try {
		execFileSync("git", ["init", "-q"], { cwd: dir });
		execFileSync("git", ["config", "user.email", "test@example.com"], { cwd: dir });
		execFileSync("git", ["config", "user.name", "Test"], { cwd: dir });
		fs.mkdirSync(path.join(dir, ".yoop"), { recursive: true });
		fs.writeFileSync(path.join(dir, "init.md"), "init\n", "utf8");
		fs.writeFileSync(path.join(dir, ".yoop", "tracked.json"), "{}\n", "utf8");
		execFileSync("git", ["add", "init.md", ".yoop/tracked.json"], { cwd: dir });
		execFileSync("git", ["commit", "-qm", "init"], { cwd: dir });

		fs.writeFileSync(path.join(dir, ".yoop", "config.json"), "{}\n", "utf8");
		fs.writeFileSync(path.join(dir, ".yoop", "theme.md"), "theme\n", "utf8");
		fs.writeFileSync(
			path.join(dir, ".yoop", "checkpoints.json"),
			Array.from({ length: 120 }, (_, i) => `line ${i}`).join("\n"),
			"utf8",
		);
		fs.writeFileSync(
			path.join(dir, ".yoop", "tracked.json"),
			Array.from({ length: 120 }, (_, i) => `changed ${i}`).join("\n"),
			"utf8",
		);
		assert.equal(runGitReminder(dir).trim(), "");

		fs.writeFileSync(path.join(dir, "第1章 中文.md"), "a\nb\nc\nd\ne", "utf8");
		const out = runGitReminder(dir, ["--min-files", "100", "--min-lines", "5"]);
		assert.match(out, /1 个未提交文件/);
		assert.match(out, /约 5 行改动/);
	} finally {
		fs.rmSync(dir, { recursive: true, force: true });
	}
});

test("split-chapters resets missing-chapter check across volumes", () => {
	const dir = makeDir("yoop-test-split-");
	try {
		const body = "正文".repeat(150);
		const novel = [
			"第一卷 启程",
			"第一章 开端",
			body,
			"第二章 继续",
			body,
			"第二卷 新篇",
			"第十章 远行",
			body,
			"第十一章 归途",
			body,
			"第十三章 落定",
			body,
		].join("\n");
		const input = path.join(dir, "novel.txt");
		fs.writeFileSync(input, novel, "utf8");
		const res = spawnSync(process.execPath, [SPLIT, input], { encoding: "utf8" });
		assert.equal(res.status, 0, res.stderr);
		const report = JSON.parse(res.stdout);
		const gaps = report.anomalies.filter((a) => a.includes("疑似缺章"));
		assert.equal(gaps.length, 1, JSON.stringify(report.anomalies));
		assert.match(gaps[0], /从第 11 章跳到第 13 章/);
	} finally {
		fs.rmSync(dir, { recursive: true, force: true });
	}
});

test("turn-end-notify absorbs async spawn errors", () => {
	const dir = makeDir("yoop-test-notify-");
	try {
		const preload = path.join(dir, "preload.cjs");
		fs.writeFileSync(
			preload,
			[
				'const cp = require("node:child_process");',
				'const { EventEmitter } = require("node:events");',
				"cp.spawn = function () {",
				"  const ee = new EventEmitter();",
				"  ee.unref = () => {};",
				"  ee.pid = 424242;",
				"  ee.kill = () => {};",
				'  process.nextTick(() => ee.emit("error", Object.assign(new Error("spawn notify-send ENOENT"), { code: "ENOENT" })));',
				"  return ee;",
				"};",
				'require("node:module").syncBuiltinESMExports();',
				"",
			].join("\n"),
			"utf8",
		);
		const env = { ...process.env };
		delete env.YOOP_HOOK_NOTIFY_DRY_RUN;
		const res = spawnSync(process.execPath, ["--import", pathToFileURL(preload).href, NOTIFY], {
			env,
			encoding: "utf8",
		});
		assert.equal(res.status, 0, res.stderr);
		assert.equal(res.stderr.trim(), "");
	} finally {
		fs.rmSync(dir, { recursive: true, force: true });
	}
});

test("install.ps1 yoop.cmd shim avoids embedding non-ASCII absolute paths", () => {
	const src = fs.readFileSync(path.join(ROOT, "install.ps1"), "utf8");
	const cmdLine = src.split(/\r?\n/).find((line) => line.includes("$cmdShim ="));
	assert.ok(cmdLine, "missing $cmdShim assignment");
	assert.ok(!cmdLine.includes("$entryJs"), `cmd shim must not interpolate $entryJs: ${cmdLine}`);
	assert.ok(cmdLine.includes("%LOCALAPPDATA%\\Yoop\\app\\bin\\yoop.mjs"), cmdLine);
	assert.match(src, /Set-Content -Path \(Join-Path \$shimDir "yoop\.cmd"\) -Value \$cmdShim -Encoding ASCII/);
});
