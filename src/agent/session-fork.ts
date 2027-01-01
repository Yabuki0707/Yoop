import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { ensureDir } from "../core/paths.js";
import {
	allocateSessionId,
	findSessionIdByFile,
	isValidSessionId,
	normalizeSessionFilePath,
	registerSessionInIndex,
} from "../core/session-id.js";
import type { PiAgentSession, PiSessionEntry } from "./pi-bridge.js";

export const YOOP_SESSION_META_TYPE = "yoop_session_meta";
const DEFAULT_SESSION_VERSION = 3;

export function readYoopSessionIdFromEntries(entries: readonly PiSessionEntry[] | null | undefined): string | null {
	if (!Array.isArray(entries)) return null;
	for (let i = entries.length - 1; i >= 0; i--) {
		const entry = entries[i];
		if (!entry || entry.type !== "custom" || entry.customType !== YOOP_SESSION_META_TYPE) continue;
		const data = entry.data as { yoopSessionId?: unknown } | undefined;
		if (typeof data?.yoopSessionId === "string" && isValidSessionId(data.yoopSessionId)) {
			return data.yoopSessionId.trim().toLowerCase();
		}
	}
	return null;
}

export function readYoopSessionIdFromFile(
	sessionFile: string | undefined,
	preloadedIndex?: ReadonlyMap<string, string>,
): string | null {
	const key = normalizeSessionFilePath(sessionFile);
	if (!key) return null;
	const indexed = preloadedIndex ? preloadedIndex.get(key) : findSessionIdByFile(sessionFile);
	if (indexed) return indexed;
	if (!sessionFile || !fs.existsSync(sessionFile)) return null;
	try {
		const lines = fs.readFileSync(sessionFile, "utf8").split(/\r?\n/);
		for (let i = lines.length - 1; i >= 0; i--) {
			const line = lines[i]?.trim();
			if (!line) continue;
			if (!line.includes(YOOP_SESSION_META_TYPE)) continue;
			const parsed = JSON.parse(line) as PiSessionEntry;
			if (parsed.type === "custom" && parsed.customType === YOOP_SESSION_META_TYPE) {
				const data = parsed.data as { yoopSessionId?: unknown } | undefined;
				if (typeof data?.yoopSessionId === "string" && isValidSessionId(data.yoopSessionId)) {
					return data.yoopSessionId.trim().toLowerCase();
				}
			}
		}
	} catch {
		return null;
	}
	return null;
}

export function ensureYoopSessionIdForSession(session: PiAgentSession, projectRoot: string): string {
	const sm = session.sessionManager;
	const sessionFile = session.sessionFile ?? sm?.getSessionFile?.();
	const fromBranch = readYoopSessionIdFromEntries(sm?.getBranch?.());
	if (fromBranch) {
		registerSessionInIndex({ sessionId: fromBranch, sessionFile, projectRoot });
		return fromBranch;
	}
	const fromFile = readYoopSessionIdFromFile(sessionFile);
	if (fromFile) {
		registerSessionInIndex({ sessionId: fromFile, sessionFile, projectRoot });
		return fromFile;
	}
	const allocated = allocateSessionId({ sessionFile, projectRoot });
	try {
		sm?.appendCustomEntry?.(YOOP_SESSION_META_TYPE, { yoopSessionId: allocated });
	} catch {
		// ignore if session manager is read-only
	}
	return allocated;
}

function generateEntryId(existing: ReadonlySet<string>): string {
	for (let i = 0; i < 64; i++) {
		const id = crypto.randomBytes(4).toString("hex");
		if (!existing.has(id)) return id;
	}
	return crypto.randomBytes(8).toString("hex");
}

export interface ExportBranchOptions {
	session: PiAgentSession;
	targetLeafId?: string | null | undefined;
	projectRoot: string;
	sessionDir: string;
}

export interface ExportBranchResult {
	sessionFile: string;
	yoopSessionId: string;
	piSessionId: string;
	entryCount: number;
}

export function exportBranchToNewSessionFile(opts: ExportBranchOptions): ExportBranchResult {
	const sm = opts.session.sessionManager;
	if (!sm) {
		throw new Error("当前会话缺少 SessionManager，无法导出分支");
	}
	const rawLeaf = opts.targetLeafId === undefined ? sm.getLeafId?.() : opts.targetLeafId;
	const rawPath = rawLeaf ? sm.getBranch(rawLeaf) : [];
	if (rawLeaf && rawPath.length === 0) {
		throw new Error(`未找到目标消息节点：${rawLeaf}`);
	}

	const headerInfo = sm.getHeader?.();
	const version = typeof headerInfo?.version === "number" ? headerInfo.version : DEFAULT_SESSION_VERSION;
	const previousFile = opts.session.sessionFile ?? sm.getSessionFile?.();

	// Re-chain retained entries without labels or parent session's yoop_session_meta
	const retained: PiSessionEntry[] = [];
	const replacementByDroppedId = new Map<string, string>();
	const pendingDroppedIds: string[] = [];
	let parentId: string | null = null;
	const usedIds = new Set<string>();

	for (const entry of rawPath) {
		const isOldMeta = entry.type === "custom" && entry.customType === YOOP_SESSION_META_TYPE;
		if (entry.type === "label" || isOldMeta) {
			pendingDroppedIds.push(entry.id);
			continue;
		}
		for (const droppedId of pendingDroppedIds) {
			replacementByDroppedId.set(droppedId, entry.id);
		}
		pendingDroppedIds.length = 0;

		const nextEntry: PiSessionEntry =
			entry.type === "compaction"
				? {
						...entry,
						parentId,
						firstKeptEntryId:
							entry.firstKeptEntryId === entry.id
								? entry.id
								: entry.firstKeptEntryId
									? (replacementByDroppedId.get(entry.firstKeptEntryId) ?? entry.firstKeptEntryId)
									: entry.firstKeptEntryId,
					}
				: { ...entry, parentId };

		retained.push(nextEntry);
		usedIds.add(nextEntry.id);
		parentId = nextEntry.id;
	}

	const piSessionId = crypto.randomUUID();
	const timestamp = new Date().toISOString();
	const fileTimestamp = timestamp.replace(/[:.]/g, "-");
	ensureDir(opts.sessionDir);
	const newSessionFile = path.join(opts.sessionDir, `${fileTimestamp}_${piSessionId}.jsonl`);
	const yoopSessionId = allocateSessionId({ sessionFile: newSessionFile, projectRoot: opts.projectRoot });

	const header = {
		type: "session",
		version,
		id: piSessionId,
		timestamp,
		cwd: path.resolve(opts.projectRoot),
		...(previousFile ? { parentSession: previousFile } : {}),
	};

	const metaEntry = {
		type: "custom",
		customType: YOOP_SESSION_META_TYPE,
		id: generateEntryId(usedIds),
		parentId,
		timestamp,
		data: { yoopSessionId },
	};

	const lines = [
		JSON.stringify(header),
		...retained.map((e) => JSON.stringify(e)),
		JSON.stringify(metaEntry),
	];
	fs.writeFileSync(newSessionFile, `${lines.join("\n")}\n`, "utf8");

	return {
		sessionFile: newSessionFile,
		yoopSessionId,
		piSessionId,
		entryCount: retained.length,
	};
}
