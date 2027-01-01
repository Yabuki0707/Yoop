import crypto from "node:crypto";
import path from "node:path";
import { withFileLock } from "./file-lock.js";
import { getYoopPaths, normalizeComparablePath, readJsonSafe, writeJsonAtomic } from "./paths.js";
import type { SessionIndexEntry } from "./types.js";

const ID_ALPHABET = "23456789abcdefghjkmnpqrstuvwxyz";
const SESSION_ID_RE = /^s-[23456789abcdefghjkmnpqrstuvwxyz]{6,12}$/;

export const MAX_SESSION_INDEX_ENTRIES = 1000;

export function normalizeSessionFilePath(filePath: string | undefined): string | undefined {
	if (!filePath) return undefined;
	return normalizeComparablePath(filePath);
}

export function isValidSessionId(id: string | undefined): id is string {
	return typeof id === "string" && SESSION_ID_RE.test(id.trim());
}

export function normalizeSessionId(id: string): string {
	return id.trim().toLowerCase();
}

function loadIndex(): Record<string, SessionIndexEntry> {
	const raw = readJsonSafe<unknown>(getYoopPaths().sessionIndexFile, {});
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
	return raw as Record<string, SessionIndexEntry>;
}

function pruneIndex(index: Record<string, SessionIndexEntry>): Record<string, SessionIndexEntry> {
	const entries = Object.values(index);
	if (entries.length <= MAX_SESSION_INDEX_ENTRIES) return index;
	entries.sort((a, b) => String(a.createdAt ?? "").localeCompare(String(b.createdAt ?? "")));
	const kept = entries.slice(-MAX_SESSION_INDEX_ENTRIES);
	const next: Record<string, SessionIndexEntry> = {};
	for (const entry of kept) next[normalizeSessionId(entry.sessionId)] = entry;
	return next;
}

function saveIndex(index: Record<string, SessionIndexEntry>): void {
	writeJsonAtomic(getYoopPaths().sessionIndexFile, pruneIndex(index));
}

function randomShortCode(length = 6): string {
	const bytes = crypto.randomBytes(length);
	let out = "";
	for (let i = 0; i < length; i++) {
		out += ID_ALPHABET[bytes[i]! % ID_ALPHABET.length]!;
	}
	return out;
}

function generateUniqueFromIndex(
	index: Record<string, SessionIndexEntry>,
	extraTakenIds?: ReadonlySet<string>,
): string {
	for (let attempt = 0; attempt < 64; attempt++) {
		const len = attempt < 32 ? 6 : 8;
		const candidate = `s-${randomShortCode(len)}`;
		if (!index[candidate] && !extraTakenIds?.has(candidate)) {
			return candidate;
		}
	}
	return `s-${crypto.randomBytes(6).toString("hex")}`;
}

export function generateUniqueSessionId(extraTakenIds?: ReadonlySet<string>): string {
	return generateUniqueFromIndex(loadIndex(), extraTakenIds);
}

export function registerSessionInIndex(params: {
	sessionId: string;
	sessionFile?: string | undefined;
	projectRoot?: string | undefined;
}): SessionIndexEntry {
	const file = getYoopPaths().sessionIndexFile;
	return withFileLock(file, () => {
		const index = loadIndex();
		const id = normalizeSessionId(params.sessionId);
		const existing = index[id];
		const entry: SessionIndexEntry = {
			sessionId: id,
			sessionFile: params.sessionFile ? path.resolve(params.sessionFile) : existing?.sessionFile,
			projectRoot: params.projectRoot ? path.resolve(params.projectRoot) : existing?.projectRoot,
			createdAt: existing?.createdAt ?? new Date().toISOString(),
		};
		index[id] = entry;
		saveIndex(index);
		return entry;
	});
}

export function allocateSessionId(params: {
	sessionFile?: string | undefined;
	projectRoot?: string | undefined;
	extraTakenIds?: ReadonlySet<string> | undefined;
} = {}): string {
	const file = getYoopPaths().sessionIndexFile;
	return withFileLock(file, () => {
		const index = loadIndex();
		const id = generateUniqueFromIndex(index, params.extraTakenIds);
		const entry: SessionIndexEntry = {
			sessionId: id,
			sessionFile: params.sessionFile ? path.resolve(params.sessionFile) : undefined,
			projectRoot: params.projectRoot ? path.resolve(params.projectRoot) : undefined,
			createdAt: new Date().toISOString(),
		};
		index[id] = entry;
		saveIndex(index);
		return id;
	});
}

export function findSessionEntryById(sessionId: string): SessionIndexEntry | null {
	const index = loadIndex();
	return index[normalizeSessionId(sessionId)] ?? null;
}

export function findSessionIdByFile(sessionFile: string | undefined): string | null {
	const norm = normalizeSessionFilePath(sessionFile);
	if (!norm) return null;
	const index = loadIndex();
	for (const entry of Object.values(index)) {
		if (normalizeSessionFilePath(entry.sessionFile) === norm) {
			return entry.sessionId;
		}
	}
	return null;
}

export function buildSessionIdByFileMap(): Map<string, string> {
	const map = new Map<string, string>();
	for (const entry of Object.values(loadIndex())) {
		const key = normalizeSessionFilePath(entry.sessionFile);
		if (key) map.set(key, normalizeSessionId(entry.sessionId));
	}
	return map;
}
