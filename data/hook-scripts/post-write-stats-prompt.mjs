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
		relPath: process.env.YOOP_REL_PATH || "",
		filePath: process.env.YOOP_FILE_PATH || "",
	};
}

const payload = readPayload();
const rel = String(payload.relPath || "").replace(/\\/g, "/");
if (rel.startsWith(".yoop/") || rel === ".yoop") {
	process.exit(0);
}

process.stdout.write(
	"如果刚写入或修改的是小说正文（不含大纲、设定、人物卡、笔记等非正文文件），请调用 text_stats 统计该文件，并在回复末尾向作者简明上报字数与节奏信息（净字数、段落数、段均与最长段字数，以及偏厚或过碎段落提示）。\n",
);
