export type HookScope = "global" | "project";

export type HookEventName =
	| "pre_tool_use"
	| "post_tool_use"
	| "post_write"
	| "turn_end"
	| "session_start"
	| "session_end";

export interface HookEventMeta {
	id: HookEventName;
	label: string;
	description: string;
}

export const HOOK_EVENT_METAS: readonly HookEventMeta[] = [
	{ id: "post_write", label: "写/改文件后 (post_write)", description: "输出会附在工具结果里提醒 AI" },
	{ id: "pre_tool_use", label: "工具执行前 (pre_tool_use)", description: "非 0 退出码可拦截操作并反馈给 AI" },
	{ id: "post_tool_use", label: "工具执行后 (post_tool_use)", description: "任意工具执行后，输出反馈给 AI" },
	{ id: "turn_end", label: "回合结束后 (turn_end)", description: "仅在终端提醒用户，不发给 AI" },
	{ id: "session_start", label: "会话开始时 (session_start)", description: "打开会话后执行，仅提醒用户" },
	{ id: "session_end", label: "会话结束时 (session_end)", description: "退出或切换会话时执行" },
];

export interface HookRule {
	id?: string | undefined;
	name?: string | undefined;
	description?: string | undefined;
	event: HookEventName;
	command: string;
	matcher?: string | undefined;
	timeoutMs?: number | undefined;
	enabled?: boolean | undefined;
	source?: HookScope | undefined;
}

export interface StoredHookEntry {
	scope: HookScope;
	index: number;
	filePath: string;
	rule: HookRule;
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

export interface HookTestResult {
	ok: boolean;
	exitCode: number;
	blocked: boolean;
	stdout: string;
	stderr: string;
	durationMs: number;
}

const VALID_EVENTS = new Set<HookEventName>(HOOK_EVENT_METAS.map((m) => m.id));

export function normalizeRule(rawItem: unknown, source?: HookScope): HookRule | null {
	if (!rawItem || typeof rawItem !== "object" || Array.isArray(rawItem)) return null;
	const obj = rawItem as Record<string, unknown>;
	const event = String(obj.event ?? "") as HookEventName;
	const command = typeof obj.command === "string" ? obj.command.trim() : "";
	if (!VALID_EVENTS.has(event) || !command) return null;
	const rule: HookRule = {
		event,
		command,
		enabled: obj.enabled !== false,
		timeoutMs: typeof obj.timeoutMs === "number" && obj.timeoutMs > 0 ? Math.floor(obj.timeoutMs) : 10_000,
	};
	if (typeof obj.id === "string" && obj.id.trim()) rule.id = obj.id.trim();
	if (typeof obj.name === "string" && obj.name.trim()) rule.name = obj.name.trim();
	if (typeof obj.description === "string" && obj.description.trim()) rule.description = obj.description.trim();
	if (typeof obj.matcher === "string" && obj.matcher.trim()) rule.matcher = obj.matcher.trim();
	if (source) rule.source = source;
	return rule;
}

export function serializeRule(rule: HookRule): Record<string, unknown> {
	const out: Record<string, unknown> = {};
	if (rule.id) out.id = rule.id;
	if (rule.name) out.name = rule.name;
	if (rule.description) out.description = rule.description;
	out.event = rule.event;
	if (rule.matcher) out.matcher = rule.matcher;
	out.command = rule.command;
	out.timeoutMs = typeof rule.timeoutMs === "number" && rule.timeoutMs > 0 ? Math.floor(rule.timeoutMs) : 10_000;
	out.enabled = rule.enabled !== false;
	return out;
}

export const KNOWN_RULE_KEYS = ["id", "name", "description", "event", "matcher", "command", "timeoutMs", "enabled"] as const;
