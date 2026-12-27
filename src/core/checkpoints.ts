import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { ensureDir, PROJECT_DIR_NAME, readJsonSafe, writeJsonAtomic } from "./paths.js";

export interface FileCheckpoint {
	id: string;
	timestamp: number;
	toolName: string;
	filePath: string;
	relPath: string;
	existed: boolean;
	beforeContent: string;
	summary: string;
}

export interface UndoResult {
	ok: boolean;
	restoredCount: number;
	restoredFiles: string[];
	undoneIds: string[];
	reason?: string | undefined;
}

const MAX_CHECKPOINTS = 40;

export class CheckpointStore {
	private readonly projectRoot: string;
	private readonly storeFile: string;
	private items: FileCheckpoint[] = [];

	constructor(projectRoot: string) {
		this.projectRoot = path.resolve(projectRoot);
		this.storeFile = path.join(this.projectRoot, PROJECT_DIR_NAME, "checkpoints.json");
		this.load();
	}

	private load(): void {
		const raw = readJsonSafe<unknown>(this.storeFile, []);
		if (!Array.isArray(raw)) {
			this.items = [];
			return;
		}
		this.items = raw.filter(
			(it): it is FileCheckpoint =>
				Boolean(it) &&
				typeof it === "object" &&
				typeof (it as FileCheckpoint).id === "string" &&
				typeof (it as FileCheckpoint).filePath === "string",
		);
	}

	private save(): void {
		try {
			writeJsonAtomic(this.storeFile, this.items.slice(-MAX_CHECKPOINTS));
		} catch {
			// ignore persistence failure on read-only fs
		}
	}

	capture(filePath: string, toolName: string, summary = ""): FileCheckpoint {
		const abs = path.resolve(filePath);
		const existed = fs.existsSync(abs) && fs.statSync(abs).isFile();
		const beforeContent = existed ? fs.readFileSync(abs, "utf8") : "";
		const relPath = path.relative(this.projectRoot, abs) || path.basename(abs);
		const cp: FileCheckpoint = {
			id: `cp-${Date.now().toString(36)}-${crypto.randomBytes(2).toString("hex")}`,
			timestamp: Date.now(),
			toolName,
			filePath: abs,
			relPath: relPath.replace(/\\/g, "/"),
			existed,
			beforeContent,
			summary: summary || `${toolName} ${relPath.replace(/\\/g, "/")}`,
		};
		this.items.push(cp);
		if (this.items.length > MAX_CHECKPOINTS) {
			this.items = this.items.slice(-MAX_CHECKPOINTS);
		}
		this.save();
		return cp;
	}

	list(): FileCheckpoint[] {
		return [...this.items].reverse();
	}

	size(): number {
		return this.items.length;
	}

	undoLatest(): UndoResult {
		const latest = this.items[this.items.length - 1];
		if (!latest) {
			return { ok: false, restoredCount: 0, restoredFiles: [], undoneIds: [], reason: "暂无可撤回的文件修改快照" };
		}
		return this.undoTo(latest.id);
	}

	undoTo(checkpointId: string): UndoResult {
		const idx = this.items.findIndex((it) => it.id === checkpointId);
		if (idx === -1) {
			return { ok: false, restoredCount: 0, restoredFiles: [], undoneIds: [], reason: `未找到检查点：${checkpointId}` };
		}

		const toRevert = this.items.slice(idx).reverse();
		const restoredSet = new Set<string>();
		const undoneIds: string[] = [];

		for (const cp of toRevert) {
			if (cp.existed) {
				ensureDir(path.dirname(cp.filePath));
				fs.writeFileSync(cp.filePath, cp.beforeContent, "utf8");
			} else if (fs.existsSync(cp.filePath)) {
				fs.unlinkSync(cp.filePath);
			}
			restoredSet.add(cp.filePath);
			undoneIds.push(cp.id);
		}

		this.items = this.items.slice(0, idx);
		this.save();

		return {
			ok: true,
			restoredCount: toRevert.length,
			restoredFiles: [...restoredSet],
			undoneIds,
		};
	}
}
