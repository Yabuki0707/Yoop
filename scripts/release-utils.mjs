import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const CHECKSUMS_FILENAME = "SHA256SUMS";

export function collectReleaseItems(pkg) {
	if (!pkg || !Array.isArray(pkg.files) || pkg.files.length === 0) {
		throw new Error("package.json 缺少非空 files[]");
	}
	const items = [...pkg.files];
	if (!items.includes("package.json")) items.push("package.json");
	return [...new Set(items)];
}

export function sha256File(filePath) {
	return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

export function writeChecksumFile(filePaths, outPath) {
	const lines = filePaths.map((file) => `${sha256File(file)}  ${path.basename(file)}`);
	fs.writeFileSync(outPath, `${lines.join("\n")}\n`, "utf8");
	return lines.length;
}

export function parseChecksumFile(text) {
	const map = new Map();
	for (const raw of text.split(/\r?\n/)) {
		const line = raw.trim();
		if (!line) continue;
		const match = /^([0-9a-fA-F]{64})\s+\*?(.+)$/.exec(line);
		if (!match) throw new Error(`校验文件行格式无效：${line}`);
		map.set(match[2].trim(), match[1].toLowerCase());
	}
	return map;
}

export function verifyChecksum(filePath, expectedHex) {
	return sha256File(filePath) === expectedHex.toLowerCase();
}

export function buildTarOwnerArgs(tarVersion) {
	if (/GNU tar/i.test(tarVersion)) return ["--owner=0", "--group=0", "--numeric-owner"];
	// bsdtar 仅数值归零即可，username/groupname 不写入；空字符串参数在部分 Windows 版 bsdtar 上会崩溃
	return ["--uid", "0", "--gid", "0"];
}

export function buildPowerShellCompressInvocation(stageDir, zipPath) {
	return {
		command: "Compress-Archive -LiteralPath $env:YOOP_ZIP_SRC -DestinationPath $env:YOOP_ZIP_DST -Force",
		env: { YOOP_ZIP_SRC: stageDir, YOOP_ZIP_DST: zipPath },
	};
}
