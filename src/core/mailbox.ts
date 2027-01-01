import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { ensureDir, getYoopPaths, readJsonSafe, writeJsonAtomic } from "./paths.js";
import { findSessionEntryById, isValidSessionId, normalizeSessionId } from "./session-id.js";
import type {
	ActiveSessionEntry,
	MailboxMessage,
	SendMessageReceipt,
	SessionOnlineStatus,
} from "./types.js";

const HEARTBEAT_STALE_MS = 30_000;

export function isProcessAlive(pid: number): boolean {
	if (!Number.isInteger(pid) || pid <= 0) return false;
	try {
		process.kill(pid, 0);
		return true;
	} catch (err) {
		const code = (err as NodeJS.ErrnoException | undefined)?.code;
		return code === "EPERM";
	}
}

function activeFileFor(sessionId: string): string {
	return path.join(getYoopPaths().activeSessionsDir, `${normalizeSessionId(sessionId)}.json`);
}

function mailboxDirFor(sessionId: string): string {
	return path.join(getYoopPaths().mailboxDir, normalizeSessionId(sessionId));
}

export function registerActiveSession(params: {
	sessionId: string;
	projectRoot: string;
	projectName: string;
	sessionFile?: string | undefined;
	busy?: boolean | undefined;
	pid?: number | undefined;
}): ActiveSessionEntry {
	const id = normalizeSessionId(params.sessionId);
	const now = Date.now();
	const entry: ActiveSessionEntry = {
		sessionId: id,
		pid: params.pid ?? process.pid,
		projectRoot: path.resolve(params.projectRoot),
		projectName: params.projectName,
		sessionFile: params.sessionFile ? path.resolve(params.sessionFile) : undefined,
		busy: Boolean(params.busy),
		startedAt: now,
		updatedAt: now,
	};
	writeJsonAtomic(activeFileFor(id), entry);
	return entry;
}

export function updateActiveSession(
	sessionId: string,
	patch: Partial<Pick<ActiveSessionEntry, "busy" | "sessionFile" | "projectName" | "projectRoot">>,
): ActiveSessionEntry | null {
	const file = activeFileFor(sessionId);
	const existing = readJsonSafe<ActiveSessionEntry | null>(file, null);
	if (!existing) return null;
	const next: ActiveSessionEntry = {
		...existing,
		...patch,
		updatedAt: Date.now(),
	};
	writeJsonAtomic(file, next);
	return next;
}

export function unregisterActiveSession(sessionId: string, expectedPid?: number): void {
	const file = activeFileFor(sessionId);
	if (!fs.existsSync(file)) return;
	if (expectedPid !== undefined) {
		const existing = readJsonSafe<ActiveSessionEntry | null>(file, null);
		if (existing && existing.pid !== expectedPid) return;
	}
	try {
		fs.unlinkSync(file);
	} catch {
		// ignore race
	}
}

export function listActiveSessions(now = Date.now()): ActiveSessionEntry[] {
	const dir = getYoopPaths().activeSessionsDir;
	if (!fs.existsSync(dir)) return [];
	const live: ActiveSessionEntry[] = [];
	for (const name of fs.readdirSync(dir)) {
		if (!name.endsWith(".json")) continue;
		const full = path.join(dir, name);
		const entry = readJsonSafe<ActiveSessionEntry | null>(full, null);
		if (!entry || !entry.sessionId) continue;
		const alive = isProcessAlive(entry.pid);
		const fresh = now - entry.updatedAt <= HEARTBEAT_STALE_MS;
		if (alive && fresh) {
			live.push(entry);
		} else if (!alive) {
			try {
				fs.unlinkSync(full);
			} catch {
				// ignore
			}
		}
	}
	return live;
}

export function getSessionOnlineStatus(
	sessionId: string,
	now = Date.now(),
): { status: SessionOnlineStatus; active: ActiveSessionEntry | null } {
	const id = normalizeSessionId(sessionId);
	const active = listActiveSessions(now).find((e) => e.sessionId === id) ?? null;
	if (active) {
		return {
			status: active.busy ? "online_busy" : "online_idle",
			active,
		};
	}
	const indexed = findSessionEntryById(id);
	return {
		status: indexed ? "offline_known" : "offline_unknown",
		active: null,
	};
}

export function formatOnlineStatusLabel(status: SessionOnlineStatus): string {
	switch (status) {
		case "online_idle":
			return "在线空闲（将自动唤醒处理）";
		case "online_busy":
			return "在线忙碌（已排队，对方本轮结束后处理）";
		case "offline_known":
			return "当前离线（已存入邮箱，对方下次恢复会话时收取）";
		case "offline_unknown":
			return "未在已知会话中找到（当前离线；已暂存邮箱，若会话号有误请核对）";
	}
}

export function deliverMailboxMessage(params: {
	fromSessionId: string;
	toSessionId: string;
	text: string;
	now?: number | undefined;
}): SendMessageReceipt {
	const fromId = normalizeSessionId(params.fromSessionId);
	const toId = normalizeSessionId(params.toSessionId);
	const text = params.text.trim();
	const now = params.now ?? Date.now();

	if (!isValidSessionId(toId)) {
		return {
			ok: false,
			delivered: false,
			messageId: "",
			fromSessionId: fromId,
			toSessionId: toId,
			targetStatus: "offline_unknown",
			note: `目标会话号格式无效：${params.toSessionId}（应形如 s-xxxxxx）`,
		};
	}
	if (!text) {
		return {
			ok: false,
			delivered: false,
			messageId: "",
			fromSessionId: fromId,
			toSessionId: toId,
			targetStatus: "offline_unknown",
			note: "消息内容不能为空",
		};
	}
	if (fromId === toId) {
		return {
			ok: false,
			delivered: false,
			messageId: "",
			fromSessionId: fromId,
			toSessionId: toId,
			targetStatus: "online_busy",
			note: "不能给当前会话自己发消息",
		};
	}

	const { status } = getSessionOnlineStatus(toId, now);
	const messageId = `msg-${now.toString(36)}-${crypto.randomBytes(3).toString("hex")}`;
	const msg: MailboxMessage = {
		id: messageId,
		fromSessionId: fromId,
		toSessionId: toId,
		text,
		createdAt: now,
	};

	const dir = ensureDir(mailboxDirFor(toId));
	const fileName = `${String(now).padStart(15, "0")}_${messageId}.json`;
	const targetFile = path.join(dir, fileName);
	try {
		writeJsonAtomic(targetFile, msg);
		return {
			ok: true,
			delivered: true,
			messageId,
			fromSessionId: fromId,
			toSessionId: toId,
			targetStatus: status,
			note: `已发出 · ${formatOnlineStatusLabel(status)}`,
		};
	} catch (err) {
		return {
			ok: false,
			delivered: false,
			messageId,
			fromSessionId: fromId,
			toSessionId: toId,
			targetStatus: status,
			note: `写入邮箱失败：${err instanceof Error ? err.message : String(err)}`,
		};
	}
}

const CLAIMED_SUFFIX_RE = /^(.*\.json)\.reading\.(\d+)$/;

function recoverClaimedFile(dir: string, name: string): string | null {
	const match = CLAIMED_SUFFIX_RE.exec(name);
	if (!match) return null;
	const pid = Number(match[2]);
	if (pid !== process.pid && isProcessAlive(pid)) return null;
	const claimed = path.join(dir, name);
	const original = path.join(dir, match[1]!);
	try {
		fs.renameSync(claimed, original);
		return original;
	} catch {
		return null;
	}
}

function readMailboxMessage(filePath: string): MailboxMessage | null {
	const msg = readJsonSafe<MailboxMessage | null>(filePath, null);
	if (!msg || typeof msg.id !== "string" || typeof msg.text !== "string" || typeof msg.fromSessionId !== "string") {
		return null;
	}
	return msg;
}

export function listMailboxMessages(sessionId: string): MailboxMessage[] {
	const dir = mailboxDirFor(sessionId);
	if (!fs.existsSync(dir)) return [];
	let names: string[] = [];
	try {
		names = fs.readdirSync(dir).sort();
	} catch {
		return [];
	}
	const out: MailboxMessage[] = [];
	for (const name of names) {
		let file = path.join(dir, name);
		if (!name.endsWith(".json")) {
			const recovered = recoverClaimedFile(dir, name);
			if (!recovered) continue;
			file = recovered;
		}
		const msg = readMailboxMessage(file);
		if (msg) out.push(msg);
	}
	return out;
}

export function acknowledgeMailboxMessages(sessionId: string, messageIds: readonly string[]): number {
	if (messageIds.length === 0) return 0;
	const ids = new Set(messageIds);
	const dir = mailboxDirFor(sessionId);
	if (!fs.existsSync(dir)) return 0;
	let names: string[] = [];
	try {
		names = fs.readdirSync(dir);
	} catch {
		return 0;
	}
	let removed = 0;
	for (const name of names) {
		let file = path.join(dir, name);
		if (!name.endsWith(".json")) {
			const recovered = recoverClaimedFile(dir, name);
			if (!recovered) continue;
			file = recovered;
		}
		const msg = readMailboxMessage(file);
		if (!msg || !ids.has(msg.id)) continue;
		try {
			fs.unlinkSync(file);
			removed++;
		} catch {
			// already removed by another process
		}
	}
	return removed;
}

export function drainMailbox(sessionId: string): MailboxMessage[] {
	const messages = listMailboxMessages(sessionId);
	acknowledgeMailboxMessages(
		sessionId,
		messages.map((m) => m.id),
	);
	return messages;
}
