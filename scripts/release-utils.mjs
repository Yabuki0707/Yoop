import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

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

const TAR_BLOCK_SIZE = 512;

function writeTarOctal(header, offset, length, value) {
	const text = value.toString(8);
	if (text.length > length - 1) throw new Error(`tar 头字段溢出：${value}`);
	header.write(`${text.padStart(length - 1, "0")}\0`, offset, length, "ascii");
}

function buildTarHeader(name, type, mode, size, mtime) {
	let prefix = "";
	let shortName = name;
	if (Buffer.byteLength(name, "utf8") > 100) {
		for (let cut = name.indexOf("/"); cut > 0; cut = name.indexOf("/", cut + 1)) {
			const candidatePrefix = name.slice(0, cut);
			const candidateName = name.slice(cut + 1);
			if (
				candidateName &&
				Buffer.byteLength(candidatePrefix, "utf8") <= 155 &&
				Buffer.byteLength(candidateName, "utf8") <= 100
			) {
				prefix = candidatePrefix;
				shortName = candidateName;
				break;
			}
		}
		if (!prefix) throw new Error(`tar 路径过长：${name}`);
	}

	const header = Buffer.alloc(TAR_BLOCK_SIZE, 0);
	header.write(shortName, 0, 100, "utf8");
	writeTarOctal(header, 100, 8, mode);
	writeTarOctal(header, 108, 8, 0);
	writeTarOctal(header, 116, 8, 0);
	writeTarOctal(header, 124, 12, size);
	writeTarOctal(header, 136, 12, mtime);
	header.write("        ", 148, 8, "ascii");
	header.write(type, 156, 1, "ascii");
	header.write("ustar\0", 257, 6, "ascii");
	header.write("00", 263, 2, "ascii");
	if (prefix) header.write(prefix, 345, 155, "utf8");

	let sum = 0;
	for (const byte of header) sum += byte;
	header.write(`${sum.toString(8).padStart(6, "0")}\0 `, 148, 8, "ascii");
	return header;
}

export function writeTarGz(stageRoot, bundleName, outPath) {
	const mtime = Number(process.env.SOURCE_DATE_EPOCH) || Math.floor(Date.now() / 1000);
	const blocks = [];
	const add = (name, type, mode, data) => {
		blocks.push(buildTarHeader(name, type, mode, data ? data.length : 0, mtime));
		if (!data || data.length === 0) return;
		blocks.push(data);
		const pad = (TAR_BLOCK_SIZE - (data.length % TAR_BLOCK_SIZE)) % TAR_BLOCK_SIZE;
		if (pad > 0) blocks.push(Buffer.alloc(pad, 0));
	};
	const walk = (relative) => {
		const abs = path.join(stageRoot, relative);
		const stat = fs.statSync(abs);
		const tarName = relative.split(path.sep).join("/");
		if (stat.isDirectory()) {
			add(`${tarName}/`, "5", 0o755, null);
			for (const child of fs.readdirSync(abs).sort()) walk(path.join(relative, child));
			return;
		}
		const data = fs.readFileSync(abs);
		const executable = data.subarray(0, 2).toString("latin1") === "#!";
		add(tarName, "0", executable ? 0o755 : 0o644, data);
	};
	walk(bundleName);
	blocks.push(Buffer.alloc(TAR_BLOCK_SIZE * 2, 0));
	fs.writeFileSync(outPath, zlib.gzipSync(Buffer.concat(blocks), { level: 9 }));
}

export function buildPowerShellCompressInvocation(stageDir, zipPath) {
	return {
		command: "Compress-Archive -LiteralPath $env:YOOP_ZIP_SRC -DestinationPath $env:YOOP_ZIP_DST -Force",
		env: { YOOP_ZIP_SRC: stageDir, YOOP_ZIP_DST: zipPath },
	};
}
