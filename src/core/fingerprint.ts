import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { normalizeComparablePath } from "./paths.js";
import type { ContentFingerprint, FileFingerprintEntry, FingerprintCheckResult } from "./types.js";

export const FILE_FINGERPRINT_PREFIX = "[文件指纹:";
export const FILE_FINGERPRINT_UPDATED_PREFIX = "[文件指纹已更新:";

export function normalizeForHash(content: string | null | undefined): string {
	return String(content ?? "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
}

export function computeContentFingerprint(content: string | null | undefined): ContentFingerprint {
	const normalized = normalizeForHash(content);
	const hash = crypto.createHash("sha256").update(normalized, "utf8").digest("hex");
	const tag = `#${hash.slice(0, 8)}`;
	return {
		hash,
		tag,
		bytes: Buffer.byteLength(normalized, "utf8"),
		lines: normalized.length === 0 ? 0 : normalized.split("\n").length,
	};
}

export interface DiskFileFingerprint extends ContentFingerprint {
	path: string;
	mtimeMs: number;
}

export function computeFileFingerprint(filePath: string): DiskFileFingerprint | null {
	const abs = path.resolve(filePath);
	if (!fs.existsSync(abs)) return null;
	const stat = fs.statSync(abs);
	if (!stat.isFile()) return null;
	const raw = fs.readFileSync(abs, "utf8");
	return {
		...computeContentFingerprint(raw),
		path: abs,
		mtimeMs: stat.mtimeMs,
	};
}

export class FileFingerprintStore {
	private readonly snapshots = new Map<string, FileFingerprintEntry>();

	private key(filePath: string): string {
		return normalizeComparablePath(filePath);
	}

	get(filePath: string): FileFingerprintEntry | null {
		return this.snapshots.get(this.key(filePath)) ?? null;
	}

	recordFromDisk(filePath: string): FileFingerprintEntry | null {
		const fp = computeFileFingerprint(filePath);
		if (!fp) {
			this.snapshots.delete(this.key(filePath));
			return null;
		}
		const entry: FileFingerprintEntry = {
			hash: fp.hash,
			tag: fp.tag,
			bytes: fp.bytes,
			lines: fp.lines,
			mtimeMs: fp.mtimeMs,
			recordedAt: Date.now(),
		};
		this.snapshots.set(this.key(filePath), entry);
		return entry;
	}

	checkBeforeMutation(filePath: string, toolName: string): FingerprintCheckResult {
		const abs = path.resolve(filePath);
		const live = computeFileFingerprint(abs);
		const name = String(toolName || "").toLowerCase();

		if (!live) {
			if (name === "edit") {
				return {
					ok: false,
					code: "MISSING",
					reason: `目标文件不存在，无法 edit：${abs}`,
				};
			}
			return { ok: true, isNew: true };
		}

		const recorded = this.get(abs);
		if (!recorded) {
			return {
				ok: false,
				code: "UNREAD",
				liveTag: live.tag,
				reason:
					`文件已存在但本会话尚未读取过（当前指纹 ${live.tag}，共 ${live.lines} 行）。` +
					`为防止盲目覆盖已有内容，请先调用 read 读取该文件后再执行 ${name}。`,
			};
		}

		if (recorded.hash !== live.hash) {
			return {
				ok: false,
				code: "STALE",
				expectedTag: recorded.tag,
				liveTag: live.tag,
				reason:
					`文件指纹不一致（已过期）：你上次读取/写入时的指纹为 ${recorded.tag}，` +
					`但磁盘上的文件已被外部或其他代理修改为 ${live.tag}（当前 ${live.lines} 行）。` +
					`为防止覆盖新改动，此次 ${name} 已被拦截。请重新调用 read 获取最新内容后再修改。`,
			};
		}

		return { ok: true, isNew: false, tag: live.tag };
	}

	clear(): void {
		this.snapshots.clear();
	}

	size(): number {
		return this.snapshots.size;
	}
}
