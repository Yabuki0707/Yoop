#!/usr/bin/env node
/**
 * 零依赖小说章节扫描与分批切分脚本（UTF-8）。
 * 用法：
 *   node split-chapters.mjs <novel.txt> [--out index.json] [--split-dir batches] [--batch-size 5]
 */
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
if (args.length === 0 || args.includes("-h") || args.includes("--help")) {
	console.log("用法: node split-chapters.mjs <novel.txt> [--out index.json] [--split-dir batches] [--batch-size 5]");
	process.exit(args.length === 0 ? 1 : 0);
}

const inputPath = path.resolve(args[0]);
let outPath = null;
let splitDir = null;
let batchSize = 5;

for (let i = 1; i < args.length; i++) {
	const arg = args[i];
	if (arg === "--out" && args[i + 1]) {
		outPath = path.resolve(args[++i]);
	} else if (arg === "--split-dir" && args[i + 1]) {
		splitDir = path.resolve(args[++i]);
	} else if (arg === "--batch-size" && args[i + 1]) {
		const n = Number.parseInt(args[++i], 10);
		if (Number.isFinite(n) && n >= 1) batchSize = n;
	}
}

if (!fs.existsSync(inputPath)) {
	console.error(`错误：找不到输入文件：${inputPath}`);
	process.exit(1);
}

let raw = fs.readFileSync(inputPath, "utf8");
if (raw.charCodeAt(0) === 0xfeff) raw = raw.slice(1);

const replacementChars = (raw.match(/\uFFFD/g) || []).length;
const encodingWarning =
	replacementChars > 5
		? `检测到 ${replacementChars} 个乱码替换符（），可能不是 UTF-8 编码，请先转换为 UTF-8 后再拆书。`
		: null;

const lines = raw.split(/\r?\n/);

const VOLUME_RE = /^\s*(第[0-9零一二三四五六七八九十百千万]+[卷部篇册集](?:[\s：:·\-].*)?)\s*$/;
const CHAPTER_RE = /^\s*(第[0-9零一二三四五六七八九十百千万]+[章节回话篇集](?:[\s：:·\-].*)?|Chapter\s+[0-9]+(?:[\s:：\-].*)?)\s*$/i;
const NUM_EXTRACT_RE = /第([0-9零一二三四五六七八九十百千万]+)[章节回话篇集]|Chapter\s+([0-9]+)/i;

function cnToInt(str) {
	if (/^\d+$/.test(str)) return Number.parseInt(str, 10);
	const digits = { 零: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
	const units = { 十: 10, 百: 100, 千: 1000, 万: 10000 };
	let total = 0;
	let section = 0;
	let current = 0;
	for (const ch of str) {
		if (ch in digits) {
			current = digits[ch];
		} else if (ch in units) {
			const unit = units[ch];
			if (unit === 10000) {
				section = (section + current) * unit;
				total += section;
				section = 0;
			} else {
				section += (current === 0 ? 1 : current) * unit;
			}
			current = 0;
		}
	}
	return total + section + current;
}

function countChars(text) {
	return text.replace(/\s+/g, "").length;
}

let currentVolume = null;
const chapters = [];

for (let i = 0; i < lines.length; i++) {
	const line = lines[i].trim();
	if (!line || line.length > 80) continue;

	if (VOLUME_RE.test(line) && !CHAPTER_RE.test(line)) {
		currentVolume = line;
		continue;
	}
	if (CHAPTER_RE.test(line)) {
		const m = line.match(NUM_EXTRACT_RE);
		const numToken = m ? (m[1] || m[2]) : null;
		const parsedNum = numToken ? cnToInt(numToken) : null;
		chapters.push({
			index: chapters.length + 1,
			volume: currentVolume,
			title: line,
			chapterNumber: parsedNum && parsedNum > 0 ? parsedNum : null,
			startLine: i + 1,
			endLine: lines.length,
			charCount: 0,
		});
	}
}

if (chapters.length === 0) {
	const totalChars = countChars(raw);
	const report = {
		source: inputPath,
		totalLines: lines.length,
		totalChars,
		chapterCount: 0,
		averageChars: 0,
		encodingWarning,
		anomalies: ["未识别到标准章节标题（如「第1章」「第一章」「Chapter 1」），可按整段/自定义规则处理。"],
		chapters: [],
	};
	const json = JSON.stringify(report, null, 2);
	if (outPath) {
		fs.mkdirSync(path.dirname(outPath), { recursive: true });
		fs.writeFileSync(outPath, json, "utf8");
	}
	console.log(json);
	process.exit(0);
}

for (let i = 0; i < chapters.length; i++) {
	const startIdx = chapters[i].startLine - 1;
	const endIdx = i + 1 < chapters.length ? chapters[i + 1].startLine - 2 : lines.length - 1;
	chapters[i].endLine = endIdx + 1;
	const body = lines.slice(startIdx + 1, endIdx + 1).join("\n");
	chapters[i].charCount = countChars(body);
}

const anomalies = [];
if (encodingWarning) anomalies.push(encodingWarning);

const seenNums = new Map();
let prevVolume = "";
let prevNum = null;
for (const ch of chapters) {
	if (ch.chapterNumber !== null) {
		const volume = ch.volume || "";
		const key = `${volume}#${ch.chapterNumber}`;
		if (seenNums.has(key)) {
			anomalies.push(`疑似重复章号：第 ${ch.chapterNumber} 章（${ch.title}，行 ${ch.startLine}）`);
		} else {
			seenNums.set(key, ch.startLine);
		}
		if (prevNum !== null && volume === prevVolume && ch.chapterNumber > prevNum + 1) {
			anomalies.push(`疑似缺章：从第 ${prevNum} 章跳到第 ${ch.chapterNumber} 章（行 ${ch.startLine}）`);
		}
		prevNum = ch.chapterNumber;
		prevVolume = volume;
	}
	if (ch.charCount < 200) {
		anomalies.push(`过短章节（${ch.charCount} 字）：${ch.title}（行 ${ch.startLine}）`);
	}
}

const totalChars = chapters.reduce((acc, c) => acc + c.charCount, 0);
const avgChars = Math.round(totalChars / chapters.length);
const report = {
	source: inputPath,
	totalLines: lines.length,
	totalChars,
	chapterCount: chapters.length,
	averageChars: avgChars,
	encodingWarning,
	anomalies,
	chapters,
};

if (splitDir) {
	fs.mkdirSync(splitDir, { recursive: true });
	let batchIdx = 1;
	for (let i = 0; i < chapters.length; i += batchSize) {
		const slice = chapters.slice(i, i + batchSize);
		const first = slice[0];
		const last = slice[slice.length - 1];
		const text = lines.slice(first.startLine - 1, last.endLine).join("\n");
		const fileName = `batch-${String(batchIdx).padStart(3, "0")}_ch${String(first.index).padStart(4, "0")}-${String(last.index).padStart(4, "0")}.txt`;
		fs.writeFileSync(path.join(splitDir, fileName), text, "utf8");
		batchIdx++;
	}
	report.splitDir = splitDir;
	report.batchCount = batchIdx - 1;
	report.batchSize = batchSize;
}

const json = JSON.stringify(report, null, 2);
if (outPath) {
	fs.mkdirSync(path.dirname(outPath), { recursive: true });
	fs.writeFileSync(outPath, json, "utf8");
}
console.log(json);
