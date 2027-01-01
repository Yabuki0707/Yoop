import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { ensureDir, normalizeComparablePath, PROJECT_DIR_NAME, writeJsonAtomic } from "./paths.js";
import { isPathInside } from "./path-safety.js";

interface FileCheckpointBase {
	id: string;
	timestamp: number;
	toolName: string;
	filePath: string;
	relPath: string;
	summary: string;
	afterHash?: string | undefined;
}

export interface ExistingFileCheckpoint extends FileCheckpointBase {
	existed: true;
	beforeContentBase64: string;
}

export interface NewFileCheckpoint extends FileCheckpointBase {
	existed: false;
}

export type FileCheckpoint = ExistingFileCheckpoint | NewFileCheckpoint;

export interface UndoResult {
	ok: boolean;
	restoredCount: number;
	restoredFiles: string[];
	undoneIds: string[];
	reason?: string | undefined;
	code?: "STALE" | undefined;
	staleFiles?: string[] | undefined;
}

export interface UndoOptions {
	force?: boolean | undefined;
}

const MAX_CHECKPOINTS = 40;
const MAX_TOTAL_BYTES = 4 * 1024 * 1024;
const GITIGNORE_CONTENT = "# yoop 检查点（含旧稿全文，勿提交到版本库）\n*\n!.gitignore\n";
const BASE64_RE = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

interface StoredCheckpoint {
	file: string;
	cp: FileCheckpoint;
}

function hashBytes(data: Buffer): string {
	return crypto.createHash("sha256").update(data).digest("hex");
}

function readFileBytesHash(filePath: string): string | null {
	try {
		const stat = fs.statSync(filePath);
		if (!stat.isFile()) return null;
		return hashBytes(fs.readFileSync(filePath));
	} catch {
		return null;
	}
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
	return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function validateCheckpoint(raw: unknown, projectRoot: string): FileCheckpoint | null {
	if (!isPlainObject(raw)) return null;
	const { id, timestamp, toolName, filePath, relPath, summary, existed, afterHash } = raw;
	if (typeof id !== "string" || !id) return null;
	if (typeof timestamp !== "number" || !Number.isFinite(timestamp)) return null;
	if (typeof toolName !== "string" || typeof filePath !== "string" || !filePath) return null;
	if (typeof relPath !== "string" || typeof summary !== "string" || typeof existed !== "boolean") return null;
	if (!path.isAbsolute(filePath) || !isPathInside(filePath, projectRoot)) return null;
	const abs = path.resolve(filePath);
	const derivedRel = path.relative(projectRoot, abs).replace(/\\/g, "/");
	if (!derivedRel || derivedRel === "." || derivedRel !== relPath) return null;
	if (afterHash !== undefined && typeof afterHash !== "string") return null;
	const base: FileCheckpointBase = {
		id,
		timestamp,
		toolName,
		filePath: abs,
		relPath: derivedRel,
		summary,
		...(typeof afterHash === "string" ? { afterHash } : {}),
	};
	if (existed) {
		const beforeContentBase64 = raw.beforeContentBase64;
		if (typeof beforeContentBase64 !== "string" || !BASE64_RE.test(beforeContentBase64)) return null;
		return { ...base, existed: true, beforeContentBase64 };
	}
	return { ...base, existed: false };
}

export class CheckpointStore {
	private readonly projectRoot: string;
	private readonly dir: string;
	private lastTimestamp = 0;

	constructor(projectRoot: string) {
		this.projectRoot = path.resolve(projectRoot);
		this.dir = path.join(this.projectRoot, PROJECT_DIR_NAME, "checkpoints");
		this.ensureStorage();
	}

	private ensureStorage(): void {
		ensureDir(this.dir);
		const gitignore = path.join(this.dir, ".gitignore");
		if (!fs.existsSync(gitignore)) fs.writeFileSync(gitignore, GITIGNORE_CONTENT, "utf8");
	}

	private listFiles(): string[] {
		try {
			return fs
				.readdirSync(this.dir)
				.filter((name) => name.endsWith(".json"))
				.sort();
		} catch {
			return [];
		}
	}

	private loadEntries(): StoredCheckpoint[] {
		const out: StoredCheckpoint[] = [];
		for (const file of this.listFiles()) {
			const full = path.join(this.dir, file);
			try {
				const raw = JSON.parse(fs.readFileSync(full, "utf8")) as unknown;
				const cp = validateCheckpoint(raw, this.projectRoot);
				if (cp) out.push({ file, cp });
			} catch {
				// ignore corrupt checkpoint files
			}
		}
		return out;
	}

	private enforceBudget(): void {
		const files = this.listFiles();
		const sized = files.map((file) => {
			const full = path.join(this.dir, file);
			let bytes = 0;
			try {
				bytes = fs.statSync(full).size;
			} catch {
				bytes = 0;
			}
			return { file, full, bytes };
		});
		let totalBytes = sized.reduce((sum, item) => sum + item.bytes, 0);
		while (sized.length > 1 && (sized.length > MAX_CHECKPOINTS || totalBytes > MAX_TOTAL_BYTES)) {
			const oldest = sized.shift();
			if (!oldest) break;
			try {
				fs.unlinkSync(oldest.full);
			} catch {
				// ignore concurrent removal
			}
			totalBytes -= oldest.bytes;
		}
	}

	capture(filePath: string, toolName: string, summary = ""): FileCheckpoint {
		const abs = path.resolve(filePath);
		if (!isPathInside(abs, this.projectRoot)) {
			throw new Error(`检查点目标越界：${abs}`);
		}
		const relPath = path.relative(this.projectRoot, abs).replace(/\\/g, "/");
		if (!relPath || relPath === ".") {
			throw new Error(`检查点目标无效：${abs}`);
		}
		let existed = false;
		let beforeContentBase64 = "";
		try {
			const stat = fs.statSync(abs);
			if (stat.isFile()) {
				existed = true;
				beforeContentBase64 = fs.readFileSync(abs).toString("base64");
			}
		} catch {
			existed = false;
		}
		const timestamp = Math.max(Date.now(), this.lastTimestamp + 1);
		this.lastTimestamp = timestamp;
		const id = `cp-${timestamp.toString(36)}-${crypto.randomBytes(3).toString("hex")}`;
		const base: FileCheckpointBase = {
			id,
			timestamp,
			toolName,
			filePath: abs,
			relPath,
			summary: summary || `${toolName} ${relPath}`,
		};
		const cp: FileCheckpoint = existed
			? { ...base, existed: true, beforeContentBase64 }
			: { ...base, existed: false };
		const file = `${String(timestamp).padStart(15, "0")}_${id}.json`;
		this.ensureStorage();
		writeJsonAtomic(path.join(this.dir, file), cp);
		this.enforceBudget();
		return cp;
	}

	markAfterMutation(filePath: string): void {
		const abs = path.resolve(filePath);
		const hash = readFileBytesHash(abs);
		if (!hash) return;
		const entries = this.loadEntries();
		for (let i = entries.length - 1; i >= 0; i--) {
			const entry = entries[i]!;
			if (normalizeComparablePath(entry.cp.filePath) !== normalizeComparablePath(abs)) continue;
			if (entry.cp.afterHash !== undefined) return;
			const next: FileCheckpoint = { ...entry.cp, afterHash: hash };
			writeJsonAtomic(path.join(this.dir, entry.file), next);
			return;
		}
	}

	list(): FileCheckpoint[] {
		return this.loadEntries()
			.map((entry) => entry.cp)
			.reverse();
	}

	size(): number {
		return this.loadEntries().length;
	}

	undoLatest(options: UndoOptions = {}): UndoResult {
		const latest = this.list()[0];
		if (!latest) {
			return { ok: false, restoredCount: 0, restoredFiles: [], undoneIds: [], reason: "暂无可撤回的文件修改快照" };
		}
		return this.undoTo(latest.id, options);
	}

	undoTo(checkpointId: string, options: UndoOptions = {}): UndoResult {
		const entries = this.loadEntries();
		const idx = entries.findIndex((entry) => entry.cp.id === checkpointId);
		if (idx === -1) {
			return { ok: false, restoredCount: 0, restoredFiles: [], undoneIds: [], reason: `未找到检查点：${checkpointId}` };
		}
		const slice = entries.slice(idx);

		for (const entry of slice) {
			if (!isPathInside(entry.cp.filePath, this.projectRoot)) {
				return {
					ok: false,
					restoredCount: 0,
					restoredFiles: [],
					undoneIds: [],
					reason: `检查点目标越界：${entry.cp.filePath}`,
				};
			}
		}

		if (!options.force) {
			const latestByFile = new Map<string, FileCheckpoint>();
			for (const entry of slice) {
				const key = normalizeComparablePath(entry.cp.filePath);
				latestByFile.set(key, entry.cp);
			}
			const staleFiles: string[] = [];
			for (const cp of latestByFile.values()) {
				const liveHash = readFileBytesHash(cp.filePath);
				if (cp.afterHash === undefined || liveHash !== cp.afterHash) {
					staleFiles.push(cp.filePath);
				}
			}
			if (staleFiles.length > 0) {
				const names = staleFiles.map((f) => path.basename(f)).join("、");
				return {
					ok: false,
					restoredCount: 0,
					restoredFiles: [],
					undoneIds: [],
					code: "STALE",
					staleFiles,
					reason: `文件在 AI 修改后已被外部修改（指纹不一致）：${names}`,
				};
			}
		}

		const earliestByFile = new Map<string, FileCheckpoint>();
		for (const entry of slice) {
			const key = normalizeComparablePath(entry.cp.filePath);
			if (!earliestByFile.has(key)) earliestByFile.set(key, entry.cp);
		}

		const restoredSet = new Set<string>();
		const undoneIds: string[] = [];
		for (const cp of earliestByFile.values()) {
			if (cp.existed) {
				ensureDir(path.dirname(cp.filePath));
				fs.writeFileSync(cp.filePath, Buffer.from(cp.beforeContentBase64, "base64"));
			} else if (fs.existsSync(cp.filePath)) {
				fs.unlinkSync(cp.filePath);
			}
			restoredSet.add(cp.filePath);
		}
		for (const entry of slice) undoneIds.push(entry.cp.id);

		for (const entry of slice) {
			try {
				fs.unlinkSync(path.join(this.dir, entry.file));
			} catch {
				// ignore concurrent removal
			}
		}

		return {
			ok: true,
			restoredCount: slice.length,
			restoredFiles: [...restoredSet],
			undoneIds,
		};
	}
}
