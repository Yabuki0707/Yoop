import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import {
	getProjectHooksFile,
	readRawRulesFromFile,
} from "./hooks-store.js";
import type { HookPayload, HookRule, HookTestResult, HookRunResult } from "./hooks-types.js";
import { getYoopPaths } from "./paths.js";
import { isProjectHooksTrusted } from "./project-trust.js";
import type { PermissionTier } from "./types.js";

export type {
	HookEventMeta,
	HookEventName,
	HookPayload,
	HookRule,
	HookRunResult,
	HookScope,
	HookTestResult,
	StoredHookEntry,
} from "./hooks-types.js";
export { HOOK_EVENT_METAS } from "./hooks-types.js";
export {
	addHookRule,
	deleteHookRule,
	getHooksFilePath,
	getProjectHooksFile,
	listAllHooks,
	listHooksByScope,
	moveHookRuleScope,
	readHooksJsonRaw,
	saveHooksJsonRaw,
	toggleHookRule,
	updateHookRule,
	validateHooksJsonText,
} from "./hooks-store.js";

const HOOK_ENV_ALLOWLIST = new Set([
	"path",
	"home",
	"userprofile",
	"homedrive",
	"homepath",
	"temp",
	"tmp",
	"tmpdir",
	"lang",
	"lc_all",
	"lc_ctype",
	"lc_messages",
	"shell",
	"term",
	"tz",
	"pwd",
	"user",
	"username",
	"logname",
	"systemroot",
	"comspec",
	"pathext",
	"systemdrive",
	"windir",
	"appdata",
	"localappdata",
	"programfiles",
	"programfiles(x86)",
	"programdata",
	"os",
	"number_of_processors",
	"processor_architecture",
	"yoop_hook_notify_dry_run",
]);

export function loadHooks(projectRoot?: string | null, onWarning?: (message: string) => void): HookRule[] {
	const globalHooks = readRawRulesFromFile(getYoopPaths().hooksFile, "global", onWarning).filter(
		(r) => r.enabled !== false,
	);
	const projectHooks =
		projectRoot && isProjectHooksTrusted(projectRoot)
			? readRawRulesFromFile(getProjectHooksFile(projectRoot), "project", onWarning).filter(
					(r) => r.enabled !== false,
				)
			: [];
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

function buildHookEnv(payload: HookPayload): NodeJS.ProcessEnv {
	const env: NodeJS.ProcessEnv = {};
	for (const [key, value] of Object.entries(process.env)) {
		if (value !== undefined && HOOK_ENV_ALLOWLIST.has(key.toLowerCase())) env[key] = value;
	}
	env.YOOP_EVENT = payload.event;
	env.YOOP_PROJECT_ROOT = path.resolve(payload.projectRoot);
	env.YOOP_HOOK_SCRIPTS_DIR = getYoopPaths().hookScriptsDir;
	if (payload.sessionId) env.YOOP_SESSION_ID = payload.sessionId;
	if (payload.toolName) env.YOOP_TOOL_NAME = payload.toolName;
	if (payload.filePath) env.YOOP_FILE_PATH = payload.filePath;
	if (payload.relPath) env.YOOP_REL_PATH = payload.relPath;
	return env;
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

	const warnings: string[] = [];
	const hooks = loadHooks(payload.projectRoot, (message) => warnings.push(`[配置损坏] ${message}`)).filter(
		(h) => h.event === payload.event && matchesHookRule(h.matcher, payload),
	);
	if (hooks.length === 0) {
		return { blocked: false, messages: warnings, executed: 0 };
	}

	const messages: string[] = [...warnings];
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
