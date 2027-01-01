import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { ensureDir, getYoopPaths, normalizeComparablePath } from "./paths.js";

const OWNED_PROMPT_FILE_RE = /^btw-\d+-[0-9a-f]{8}\.txt$/;
const STALE_TEMP_MS = 24 * 60 * 60 * 1000;

function pruneStalePromptFiles(tmpDir: string, now: number): void {
	let names: string[] = [];
	try {
		names = fs.readdirSync(tmpDir);
	} catch {
		return;
	}
	for (const name of names) {
		if (!OWNED_PROMPT_FILE_RE.test(name)) continue;
		const full = path.join(tmpDir, name);
		try {
			const stat = fs.statSync(full);
			if (now - stat.mtimeMs > STALE_TEMP_MS) fs.unlinkSync(full);
		} catch {
			// already removed or locked; leave for next prune
		}
	}
}

export function writeTempPromptFile(text: string): string {
	const tmpDir = ensureDir(getYoopPaths().tmpDir);
	const now = Date.now();
	pruneStalePromptFiles(tmpDir, now);
	const file = path.join(tmpDir, `btw-${now}-${crypto.randomBytes(4).toString("hex")}.txt`);
	fs.writeFileSync(file, text, "utf8");
	return file;
}

export function consumeOwnedPromptFile(filePath: string): string | null {
	const tmpDir = getYoopPaths().tmpDir;
	const resolved = path.resolve(filePath);
	if (
		normalizeComparablePath(path.dirname(resolved)) !== normalizeComparablePath(tmpDir) ||
		!OWNED_PROMPT_FILE_RE.test(path.basename(resolved))
	) {
		throw new Error(`--prompt-file 仅接受 Yoop 自建的临时提示文件（${tmpDir} 下的 btw-*.txt）`);
	}
	if (!fs.existsSync(resolved)) {
		throw new Error(`找不到 --prompt-file 指定的临时提示文件：${resolved}`);
	}
	if (!fs.lstatSync(resolved).isFile()) {
		throw new Error(`--prompt-file 不是普通文件：${resolved}`);
	}
	const text = fs.readFileSync(resolved, "utf8").trim() || null;
	fs.unlinkSync(resolved);
	return text;
}
