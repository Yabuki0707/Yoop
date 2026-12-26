import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

/**
 * Normalize CRLF/CR to LF so Windows line-ending conversions don't cause false drift.
 */
export function normalizeForHash(content) {
	return String(content ?? "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
}

/**
 * Compute full SHA-256 hash and short 8-char fingerprint tag (inspired by oh-my-pi hashline snapshot tags).
 */
export function computeContentFingerprint(content) {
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

export function computeFileFingerprint(filePath) {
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

/**
 * Per-session (shared between main agent and subagents) file snapshot/fingerprint store.
 * Inspired by can1357/oh-my-pi's InMemorySnapshotStore + stale-detection protocol.
 */
export class FileFingerprintStore {
	constructor() {
		/** @type {Map<string, { hash: string, tag: string, bytes: number, lines: number, mtimeMs: number, recordedAt: number }>} */
		this.snapshots = new Map();
	}

	_key(filePath) {
		const abs = path.resolve(filePath);
		return process.platform === "win32" ? abs.toLowerCase() : abs;
	}

	get(filePath) {
		return this.snapshots.get(this._key(filePath)) || null;
	}

	/**
	 * Record the live file's fingerprint after a read or successful mutation.
	 */
	recordFromDisk(filePath) {
		const fp = computeFileFingerprint(filePath);
		if (!fp) {
			this.snapshots.delete(this._key(filePath));
			return null;
		}
		const entry = {
			hash: fp.hash,
			tag: fp.tag,
			bytes: fp.bytes,
			lines: fp.lines,
			mtimeMs: fp.mtimeMs,
			recordedAt: Date.now(),
		};
		this.snapshots.set(this._key(filePath), entry);
		return entry;
	}

	/**
	 * Check whether a write or edit is safe against external mid-session modifications.
	 * Returns:
	 *   { ok: true, isNew: boolean, tag?: string }
	 *   { ok: false, code: "MISSING" | "UNREAD" | "STALE", reason: string, expectedTag?: string, liveTag?: string }
	 */
	checkBeforeMutation(filePath, toolName) {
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

	clear() {
		this.snapshots.clear();
	}

	size() {
		return this.snapshots.size;
	}
}
