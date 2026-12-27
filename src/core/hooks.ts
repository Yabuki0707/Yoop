import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { ensureDir, getYoopPaths, PROJECT_DIR_NAME, readJsonSafe, writeJsonAtomic } from "./paths.js";
import type { PermissionTier } from "./types.js";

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

function normalizeRule(rawItem: unknown, source?: HookScope): HookRule | null {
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

function serializeRule(rule: HookRule): Record<string, unknown> {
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

function readRawRulesFromFile(filePath: string, source: HookScope): HookRule[] {
	const raw = readJsonSafe<unknown>(filePath, null);
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
	const list = (raw as { hooks?: unknown }).hooks;
	if (!Array.isArray(list)) return [];
	const out: HookRule[] = [];
	for (const item of list) {
		const normalized = normalizeRule(item, source);
		if (normalized) out.push(normalized);
	}
	return out;
}

function writeRulesToFile(filePath: string, rules: HookRule[]): void {
	writeJsonAtomic(filePath, { hooks: rules.map(serializeRule) });
}

export function getProjectHooksFile(projectRoot: string): string {
	return path.join(path.resolve(projectRoot), PROJECT_DIR_NAME, "hooks.json");
}

export function getHooksFilePath(scope: HookScope, projectRoot?: string | null): string {
	if (scope === "project") {
		if (!projectRoot) throw new Error("未绑定项目，无法读写项目 Hooks");
		return getProjectHooksFile(projectRoot);
	}
	return getYoopPaths().hooksFile;
}

export function listHooksByScope(scope: HookScope, projectRoot?: string | null): StoredHookEntry[] {
	if (scope === "project" && !projectRoot) return [];
	const filePath = getHooksFilePath(scope, projectRoot);
	return readRawRulesFromFile(filePath, scope).map((rule, index) => ({ scope, index, filePath, rule }));
}

export function listAllHooks(projectRoot?: string | null): StoredHookEntry[] {
	const projectList = projectRoot ? listHooksByScope("project", projectRoot) : [];
	const globalList = listHooksByScope("global", projectRoot);
	return [...projectList, ...globalList];
}

export function loadHooks(projectRoot?: string | null): HookRule[] {
	const globalHooks = readRawRulesFromFile(getYoopPaths().hooksFile, "global").filter((r) => r.enabled !== false);
	const projectHooks = projectRoot
		? readRawRulesFromFile(getProjectHooksFile(projectRoot), "project").filter((r) => r.enabled !== false)
		: [];
	return [...globalHooks, ...projectHooks];
}

export function readHooksJsonRaw(filePath: string): string {
	if (!fs.existsSync(filePath)) return `${JSON.stringify({ hooks: [] }, null, 2)}\n`;
	return fs.readFileSync(filePath, "utf8");
}

export function validateHooksJsonText(rawText: string): HookRule[] {
	const parsed = JSON.parse(rawText) as unknown;
	if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
		throw new Error("顶层必须是 JSON 对象，例如 { \"hooks\": [] }");
	}
	const hooks = (parsed as { hooks?: unknown }).hooks;
	if (!Array.isArray(hooks)) {
		throw new Error("缺少 hooks 数组字段");
	}
	const out: HookRule[] = [];
	for (let i = 0; i < hooks.length; i++) {
		const item = hooks[i];
		const normalized = normalizeRule(item);
		if (!normalized) {
			throw new Error(`第 ${i + 1} 条规则无效：需要合法的 event 和非空 command`);
		}
		out.push(normalized);
	}
	return out;
}

export function saveHooksJsonRaw(filePath: string, rawText: string): HookRule[] {
	const validated = validateHooksJsonText(rawText);
	ensureDir(path.dirname(filePath));
	writeRulesToFile(filePath, validated);
	return validated;
}

export function addHookRule(scope: HookScope, projectRoot: string | null | undefined, rule: HookRule): StoredHookEntry {
	const filePath = getHooksFilePath(scope, projectRoot);
	const list = readRawRulesFromFile(filePath, scope);
	const normalized = normalizeRule(rule, scope);
	if (!normalized) throw new Error("Hook 规则无效：需要合法的 event 与非空 command");
	list.push(normalized);
	writeRulesToFile(filePath, list);
	return { scope, index: list.length - 1, filePath, rule: normalized };
}

export function updateHookRule(
	scope: HookScope,
	projectRoot: string | null | undefined,
	index: number,
	patch: Partial<HookRule>,
): HookRule {
	const filePath = getHooksFilePath(scope, projectRoot);
	const list = readRawRulesFromFile(filePath, scope);
	const existing = list[index];
	if (!existing) throw new Error("目标 Hook 不存在");
	const merged = normalizeRule({ ...existing, ...patch }, scope);
	if (!merged) throw new Error("修改后的 Hook 规则无效");
	list[index] = merged;
	writeRulesToFile(filePath, list);
	return merged;
}

export function toggleHookRule(scope: HookScope, projectRoot: string | null | undefined, index: number): boolean {
	const filePath = getHooksFilePath(scope, projectRoot);
	const list = readRawRulesFromFile(filePath, scope);
	const existing = list[index];
	if (!existing) throw new Error("目标 Hook 不存在");
	const nextEnabled = existing.enabled === false;
	list[index] = { ...existing, enabled: nextEnabled };
	writeRulesToFile(filePath, list);
	return nextEnabled;
}

export function deleteHookRule(scope: HookScope, projectRoot: string | null | undefined, index: number): void {
	const filePath = getHooksFilePath(scope, projectRoot);
	const list = readRawRulesFromFile(filePath, scope);
	if (index < 0 || index >= list.length) throw new Error("目标 Hook 不存在");
	list.splice(index, 1);
	writeRulesToFile(filePath, list);
}

export function moveHookRuleScope(
	fromScope: HookScope,
	projectRoot: string | null | undefined,
	index: number,
): StoredHookEntry {
	const toScope: HookScope = fromScope === "project" ? "global" : "project";
	const fromFile = getHooksFilePath(fromScope, projectRoot);
	const list = readRawRulesFromFile(fromFile, fromScope);
	const target = list[index];
	if (!target) throw new Error("目标 Hook 不存在");
	const added = addHookRule(toScope, projectRoot, { ...target, source: toScope });
	list.splice(index, 1);
	writeRulesToFile(fromFile, list);
	return added;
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

function buildHookEnv(payload: HookPayload): NodeJS.ProcessEnv {
	return {
		...process.env,
		YOOP_EVENT: payload.event,
		YOOP_PROJECT_ROOT: path.resolve(payload.projectRoot),
		YOOP_HOOK_SCRIPTS_DIR: getYoopPaths().hookScriptsDir,
		...(payload.sessionId ? { YOOP_SESSION_ID: payload.sessionId } : {}),
		...(payload.toolName ? { YOOP_TOOL_NAME: payload.toolName } : {}),
		...(payload.filePath ? { YOOP_FILE_PATH: payload.filePath } : {}),
		...(payload.relPath ? { YOOP_REL_PATH: payload.relPath } : {}),
	};
}

export function testRunSingleHook(rule: HookRule, projectRoot: string): HookTestResult {
	const root = path.resolve(projectRoot);
	const sampleFile = findSampleTextFile(root);
	const payload: HookPayload = {
		event: rule.event,
		projectRoot: root,
		sessionId: "test-session",
		toolName: rule.event === "post_write" || rule.event === "pre_tool_use" ? "write" : undefined,
		filePath: sampleFile ?? undefined,
		relPath: sampleFile ? path.relative(root, sampleFile).replace(/\\/g, "/") : undefined,
	};
	const started = Date.now();
	const res = spawnSync(rule.command, {
		cwd: root,
		env: buildHookEnv(payload),
		input: JSON.stringify(payload),
		encoding: "utf8",
		shell: true,
		timeout: rule.timeoutMs ?? 10_000,
	});
	const durationMs = Date.now() - started;
	const stdout = (res.stdout ?? "").trim();
	const stderr = (res.stderr ?? "").trim();
	const exitCode = res.status ?? (res.error ? 1 : 0);
	const blocked = exitCode !== 0 && rule.event === "pre_tool_use";
	return { ok: exitCode === 0, exitCode, blocked, stdout, stderr, durationMs };
}

function findSampleTextFile(root: string): string | null {
	try {
		for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
			if (entry.isFile() && /\.(md|txt)$/i.test(entry.name)) {
				return path.join(root, entry.name);
			}
		}
	} catch {
		// ignore
	}
	return null;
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
		const res = spawnSync(hook.command, {
			cwd: path.resolve(payload.projectRoot),
			env: buildHookEnv(payload),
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
