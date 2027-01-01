#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

function parseArgs(argv) {
	let minFiles = 3;
	let minLines = 80;
	for (let i = 0; i < argv.length; i++) {
		if (argv[i] === "--min-files" && argv[i + 1]) {
			const n = Number(argv[++i]);
			if (Number.isFinite(n) && n >= 1) minFiles = Math.floor(n);
		} else if (argv[i] === "--min-lines" && argv[i + 1]) {
			const n = Number(argv[++i]);
			if (Number.isFinite(n) && n >= 1) minLines = Math.floor(n);
		}
	}
	return { minFiles, minLines };
}

function readPayload() {
	try {
		const raw = fs.readFileSync(0, "utf8").trim();
		if (raw) return JSON.parse(raw);
	} catch {
		// fall back to env
	}
	return { projectRoot: process.env.YOOP_PROJECT_ROOT || process.cwd() };
}

function git(cwd, args) {
	return execFileSync("git", args, {
		cwd,
		encoding: "utf8",
		stdio: ["ignore", "pipe", "ignore"],
	});
}

function sumNumstat(output) {
	let total = 0;
	for (const line of output.split(/\r?\n/)) {
		const parts = line.split("\t");
		if (parts.length < 3) continue;
		const add = Number(parts[0]);
		const del = Number(parts[1]);
		if (Number.isFinite(add)) total += add;
		if (Number.isFinite(del)) total += del;
	}
	return total;
}

function isYoopMetadata(rel) {
	const norm = rel.replace(/\\/g, "/");
	return norm === ".yoop" || norm.startsWith(".yoop/");
}

function parsePorcelainZ(output) {
	const records = output.split("\0").filter(Boolean);
	const entries = [];
	for (let i = 0; i < records.length; i++) {
		const rec = records[i];
		if (rec.length < 4) continue;
		const status = rec.slice(0, 2);
		const rel = rec.slice(3);
		if (/[RC]/.test(status)) i++;
		if (isYoopMetadata(rel)) continue;
		entries.push({ status, rel });
	}
	return entries;
}

const { minFiles, minLines } = parseArgs(process.argv.slice(2));
const payload = readPayload();
const cwd = path.resolve(String(payload.projectRoot || process.cwd()));

try {
	const inside = git(cwd, ["rev-parse", "--is-inside-work-tree"]).trim();
	if (inside !== "true") process.exit(0);
} catch {
	process.exit(0);
}

let statusOut = "";
try {
	statusOut = git(cwd, ["-c", "core.quotepath=false", "status", "--porcelain", "-z", "-uall"]);
} catch {
	process.exit(0);
}

const entries = parsePorcelainZ(statusOut);
if (entries.length === 0) process.exit(0);

let changedLines = 0;
try {
	changedLines += sumNumstat(git(cwd, ["-c", "core.quotepath=false", "diff", "--numstat", "--", ".", ":(exclude).yoop"]));
	changedLines += sumNumstat(git(cwd, ["-c", "core.quotepath=false", "diff", "--cached", "--numstat", "--", ".", ":(exclude).yoop"]));
} catch {
	// ignore diff errors (e.g. unborn HEAD)
}

for (const entry of entries) {
	if (!entry.status.startsWith("??")) continue;
	const full = path.join(cwd, entry.rel);
	try {
		const st = fs.statSync(full);
		if (st.isFile() && st.size <= 1024 * 1024 && /\.(md|txt|json)$/i.test(entry.rel)) {
			const text = fs.readFileSync(full, "utf8");
			changedLines += text.split(/\r?\n/).length;
		}
	} catch {
		// ignore unreadable file
	}
}

if (entries.length >= minFiles || changedLines >= minLines) {
	process.stdout.write(
		`Git 提醒：当前有 ${entries.length} 个未提交文件（约 ${changedLines} 行改动，阈值 ${minFiles} 文件/${minLines} 行），建议整理清晰的提交说明后及时 commit。\n`,
	);
}
