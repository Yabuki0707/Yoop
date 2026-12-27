#!/usr/bin/env node
import fs from "node:fs";

function readPayload() {
	try {
		const raw = fs.readFileSync(0, "utf8").trim();
		if (raw) return JSON.parse(raw);
	} catch {
		// fall back to env
	}
	return {
		filePath: process.env.YOOP_FILE_PATH || "",
		relPath: process.env.YOOP_REL_PATH || "",
	};
}

const payload = readPayload();
const rel = String(payload.relPath || "").replace(/\\/g, "/");
const filePath = String(payload.filePath || "");
if (!filePath || rel.startsWith(".yoop/") || !fs.existsSync(filePath)) {
	process.exit(0);
}

const stat = fs.statSync(filePath);
if (!stat.isFile() || stat.size > 2 * 1024 * 1024) {
	process.exit(0);
}

const content = fs.readFileSync(filePath, "utf8");
const lines = content.split(/\r?\n/);

const PAIRS = [
	{ open: "“", close: "”", label: "中文双引号 “”" },
	{ open: "「", close: "」", label: "直角引号 「」" },
	{ open: "『", close: "』", label: "双直角引号 『』" },
	{ open: "（", close: "）", label: "中文括号 （）" },
	{ open: "《", close: "》", label: "书名号 《》" },
];

const DUP_PUNCT_RE = /(，，|。。|、、|；；|：：|,,)/;
const issues = [];
let inFence = false;

const stacks = new Map(PAIRS.map((p) => [p.open, []]));

for (let i = 0; i < lines.length; i++) {
	const rawLine = lines[i] || "";
	const trimmed = rawLine.trim();
	if (trimmed.startsWith("```") || trimmed.startsWith("~~~")) {
		inFence = !inFence;
		continue;
	}
	if (inFence) continue;

	const cleanLine = rawLine.replace(/`[^`]*`/g, "");
	const dup = cleanLine.match(DUP_PUNCT_RE);
	if (dup && issues.length < 6) {
		issues.push(`第 ${i + 1} 行存在连续重复标点「${dup[1]}」`);
	}

	for (const ch of cleanLine) {
		for (const p of PAIRS) {
			if (ch === p.open) {
				stacks.get(p.open).push(i + 1);
			} else if (ch === p.close) {
				const st = stacks.get(p.open);
				if (st.length > 0) {
					st.pop();
				} else if (issues.length < 6) {
					issues.push(`第 ${i + 1} 行出现多余的闭合符号「${p.close}」（${p.label}）`);
				}
			}
		}
	}
}

for (const p of PAIRS) {
	const unclosed = stacks.get(p.open);
	if (unclosed.length > 0 && issues.length < 6) {
		const sample = unclosed.slice(0, 3).map((n) => `第 ${n} 行`).join("、");
		issues.push(`${p.label} 有 ${unclosed.length} 处未闭合（起于 ${sample}）`);
	}
}

if (issues.length > 0) {
	const name = rel || filePath;
	process.stdout.write(`中文标点体检（${name}）：${issues.join("；")}。请顺手核对修复。\n`);
}
