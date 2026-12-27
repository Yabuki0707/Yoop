import { spawnSync } from "node:child_process";
import path from "node:path";
import { getYoopPaths, PROJECT_DIR_NAME, readJsonSafe } from "./paths.js";
import type { PermissionTier } from "./types.js";

export type HookEventName =
	| "pre_tool_use"
	| "post_tool_use"
	| "post_write"
	| "turn_end"
	| "session_start"
	| "session_end";

export interface HookRule {
	event: HookEventName;
	command: string;
	matcher?: string | undefined;
	timeoutMs?: number | undefined;
	enabled?: boolean | undefined;
	source?: "global" | "project" | undefined;
}

export interface HookPayload {
	event: HookEventName;
	projectRoot: string;
	sessionId?: string | undefined;
	toolName?: string | undefined;
	filePath?: string | undefined;
	relPath?: string | undefined;
	input?: Record<string, unknown> | undefined;
	isError?: boolean | undefined;
}

export interface HookRunResult {
	blocked: boolean;
	blockReason?: string | undefined;
	messages: string[];
	executed: number;
}

const VALID_EVENTS = new Set<HookEventName>([
	"pre_tool_use",
	"post_tool_use",
	"post_write",
	"turn_end",
	"session_start",
	"session_end",
]);

function readHooksFromFile(filePath: string, source: "global" | "project"): HookRule[] {
	const raw = readJsonSafe<unknown>(filePath, null);
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
	const list = (raw as { hooks?: unknown }).hooks;
	if (!Array.isArray(list)) return [];
	const out: HookRule[] = [];
	for (const item of list) {
		if (!item || typeof item !== "object" || Array.isArray(item)) continue;
		const obj = item as Record<string, unknown>;
		const event = String(obj.event ?? "") as HookEventName;
		const command = typeof obj.command === "string" ? obj.command.trim() : "";
		if (!VALID_EVENTS.has(event) || !command) continue;
		if (obj.enabled === false) continue;
		out.push({
			event,
			command,
			matcher: typeof obj.matcher === "string" && obj.matcher.trim() ? obj.matcher.trim() : undefined,
			timeoutMs: typeof obj.timeoutMs === "number" && obj.timeoutMs > 0 ? obj.timeoutMs : 10_000,
			enabled: true,
			source,
		});
	}
	return out;
}

export function getProjectHooksFile(projectRoot: string): string {
	return path.join(path.resolve(projectRoot), PROJECT_DIR_NAME, "hooks.json");
}

export function loadHooks(projectRoot?: string | null): HookRule[] {
	const globalHooks = readHooksFromFile(getYoopPaths().hooksFile, "global");
	const projectHooks = projectRoot ? readHooksFromFile(getProjectHooksFile(projectRoot), "project") : [];
	return [...globalHooks, ...projectHooks];
}

function globToRegex(pattern: string): RegExp {
	const escaped = pattern
		.replace(/[.+^${}()|[\]\\]/g, "\\$&")
		.replace(/\*/g, ".*")
		.replace(/\?/g, ".");
	return new RegExp(`^${escaped}$`, "i");
}

export function matchesHookRule(matcher: string | undefined, payload: HookPayload): boolean {
	if (!matcher || matcher === "*") return true;
	const candidates = [
		payload.toolName ?? "",
		payload.relPath ?? "",
		payload.filePath ? path.basename(payload.filePath) : "",
	].filter(Boolean);
	if (candidates.length === 0) return false;

	const parts = matcher.split("|").map((s) => s.trim()).filter(Boolean);
	for (const part of parts) {
		const re = globToRegex(part);
		if (candidates.some((c) => re.test(c))) return true;
	}
	return false;
}

export function runHooksForEvent(
	payload: HookPayload,
	options: { permissionTier?: PermissionTier | undefined } = {},
): HookRunResult {
	if (options.permissionTier === "readonly") {
		return { blocked: false, messages: [], executed: 0 };
	}

	const hooks = loadHooks(payload.projectRoot).filter(
		(h) => h.event === payload.event && matchesHookRule(h.matcher, payload),
	);
	if (hooks.length === 0) {
		return { blocked: false, messages: [], executed: 0 };
	}

	const messages: string[] = [];
	let executed = 0;

	for (const hook of hooks) {
		executed++;
		const env: NodeJS.ProcessEnv = {
			...process.env,
			YOOP_EVENT: payload.event,
			YOOP_PROJECT_ROOT: path.resolve(payload.projectRoot),
			...(payload.sessionId ? { YOOP_SESSION_ID: payload.sessionId } : {}),
			...(payload.toolName ? { YOOP_TOOL_NAME: payload.toolName } : {}),
			...(payload.filePath ? { YOOP_FILE_PATH: payload.filePath } : {}),
			...(payload.relPath ? { YOOP_REL_PATH: payload.relPath } : {}),
		};
		const res = spawnSync(hook.command, {
			cwd: path.resolve(payload.projectRoot),
			env,
			input: JSON.stringify(payload),
			encoding: "utf8",
			shell: true,
			timeout: hook.timeoutMs ?? 10_000,
		});

		const stdout = (res.stdout ?? "").trim();
		const stderr = (res.stderr ?? "").trim();
		const exitCode = res.status ?? (res.error ? 1 : 0);

		if (exitCode !== 0 && payload.event === "pre_tool_use") {
			const reason = stderr || stdout || `Hook 拦截了操作（exit=${exitCode}）`;
			return { blocked: true, blockReason: reason, messages, executed };
		}
		if (stdout) messages.push(stdout);
		else if (exitCode !== 0 && stderr) messages.push(`[Hook 错误] ${stderr}`);
	}

	return { blocked: false, messages, executed };
}
