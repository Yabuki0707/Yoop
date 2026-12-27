import crypto from "node:crypto";
import path from "node:path";
import { getYoopPaths, readJsonSafe, writeJsonAtomic } from "./paths.js";
import type { SessionIndexEntry } from "./types.js";

const ID_ALPHABET = "23456789abcdefghjkmnpqrstuvwxyz";
const SESSION_ID_RE = /^s-[23456789abcdefghjkmnpqrstuvwxyz]{6,12}$/;

function normalizeFilePath(filePath: string | undefined): string | undefined {
	if (!filePath) return undefined;
	const abs = path.resolve(filePath);
	return process.platform === "win32" ? abs.toLowerCase() : abs;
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

function saveIndex(index: Record<string, SessionIndexEntry>): void {
	writeJsonAtomic(getYoopPaths().sessionIndexFile, index);
}

function randomShortCode(length = 6): string {
	const bytes = crypto.randomBytes(length);
	let out = "";
	for (let i = 0; i < length; i++) {
		out += ID_ALPHABET[bytes[i]! % ID_ALPHABET.length]!;
	}
	return out;
}

export function generateUniqueSessionId(extraTakenIds?: ReadonlySet<string>): string {
	const index = loadIndex();
	for (let attempt = 0; attempt < 64; attempt++) {
		const len = attempt < 32 ? 6 : 8;
		const candidate = `s-${randomShortCode(len)}`;
		if (!index[candidate] && !extraTakenIds?.has(candidate)) {
			return candidate;
		}
	}
	return `s-${crypto.randomBytes(6).toString("hex")}`;
}

export function registerSessionInIndex(params: {
	sessionId: string;
	sessionFile?: string | undefined;
	projectRoot?: string | undefined;
}): SessionIndexEntry {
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
}

export function allocateSessionId(params: {
	sessionFile?: string | undefined;
	projectRoot?: string | undefined;
	extraTakenIds?: ReadonlySet<string> | undefined;
} = {}): string {
	const id = generateUniqueSessionId(params.extraTakenIds);
	registerSessionInIndex({
		sessionId: id,
		sessionFile: params.sessionFile,
		projectRoot: params.projectRoot,
	});
	return id;
}

export function findSessionEntryById(sessionId: string): SessionIndexEntry | null {
	const index = loadIndex();
	return index[normalizeSessionId(sessionId)] ?? null;
}

export function findSessionIdByFile(sessionFile: string | undefined): string | null {
	const norm = normalizeFilePath(sessionFile);
	if (!norm) return null;
	const index = loadIndex();
	for (const entry of Object.values(index)) {
		if (normalizeFilePath(entry.sessionFile) === norm) {
			return entry.sessionId;
		}
	}
	return null;
}

export function listSessionIndex(): SessionIndexEntry[] {
	return Object.values(loadIndex());
}
