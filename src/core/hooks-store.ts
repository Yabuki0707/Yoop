import fs from "node:fs";
import path from "node:path";
import { withFileLock, withFileLocks } from "./file-lock.js";
import { KNOWN_RULE_KEYS, normalizeRule, serializeRule } from "./hooks-types.js";
import type { HookRule, HookScope, StoredHookEntry } from "./hooks-types.js";
import { ensureDir, getYoopPaths, PROJECT_DIR_NAME, writeJsonAtomic } from "./paths.js";

interface RawHooksDocument {
	root: Record<string, unknown>;
	hooks: unknown[];
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
	return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function readRawDocument(
	filePath: string,
	strict: boolean,
	onWarning?: (message: string) => void,
): RawHooksDocument {
	if (!fs.existsSync(filePath)) return { root: {}, hooks: [] };
	let raw: unknown;
	try {
		raw = JSON.parse(fs.readFileSync(filePath, "utf8")) as unknown;
	} catch (err) {
		const message = `hooks.json 解析失败：${err instanceof Error ? err.message : String(err)}`;
		if (strict) throw new Error(message);
		onWarning?.(message);
		return { root: {}, hooks: [] };
	}
	if (!isPlainObject(raw)) {
		const message = "hooks.json 顶层必须是 JSON 对象";
		if (strict) throw new Error(message);
		onWarning?.(message);
		return { root: {}, hooks: [] };
	}
	if (!Array.isArray(raw.hooks)) {
		const message = "hooks.json 缺少 hooks 数组字段";
		if (strict) throw new Error(message);
		onWarning?.(message);
		return { root: raw, hooks: [] };
	}
	return { root: raw, hooks: raw.hooks };
}

function writeDocument(filePath: string, doc: RawHooksDocument): void {
	writeJsonAtomic(filePath, { ...doc.root, hooks: doc.hooks });
}

function readRawRulesFromFile(
	filePath: string,
	source: HookScope,
	onWarning?: (message: string) => void,
): HookRule[] {
	const doc = readRawDocument(filePath, false, onWarning);
	const out: HookRule[] = [];
	for (const item of doc.hooks) {
		const normalized = normalizeRule(item, source);
		if (normalized) out.push(normalized);
	}
	return out;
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
	const doc = readRawDocument(filePath, false);
	const out: StoredHookEntry[] = [];
	for (let index = 0; index < doc.hooks.length; index++) {
		const rule = normalizeRule(doc.hooks[index], scope);
		if (rule) out.push({ scope, index, filePath, rule });
	}
	return out;
}

export function listAllHooks(projectRoot?: string | null): StoredHookEntry[] {
	const projectList = projectRoot ? listHooksByScope("project", projectRoot) : [];
	const globalList = listHooksByScope("global", projectRoot);
	return [...projectList, ...globalList];
}

export { readRawRulesFromFile };

export function readHooksJsonRaw(filePath: string): string {
	if (!fs.existsSync(filePath)) return `${JSON.stringify({ hooks: [] }, null, 2)}\n`;
	return fs.readFileSync(filePath, "utf8");
}

export function validateHooksJsonText(rawText: string): HookRule[] {
	const parsed = JSON.parse(rawText) as unknown;
	if (!isPlainObject(parsed)) {
		throw new Error("顶层必须是 JSON 对象，例如 { \"hooks\": [] }");
	}
	const hooks = parsed.hooks;
	if (!Array.isArray(hooks)) {
		throw new Error("缺少 hooks 数组字段");
	}
	const out: HookRule[] = [];
	for (let i = 0; i < hooks.length; i++) {
		const normalized = normalizeRule(hooks[i]);
		if (!normalized) {
			throw new Error(`第 ${i + 1} 条规则无效：需要合法的 event 和非空 command`);
		}
		out.push(normalized);
	}
	return out;
}

export function saveHooksJsonRaw(filePath: string, rawText: string): HookRule[] {
	const validated = validateHooksJsonText(rawText);
	const parsed = JSON.parse(rawText) as unknown;
	withFileLock(filePath, () => {
		ensureDir(path.dirname(filePath));
		writeJsonAtomic(filePath, parsed);
	});
	return validated;
}

export function addHookRule(scope: HookScope, projectRoot: string | null | undefined, rule: HookRule): StoredHookEntry {
	const filePath = getHooksFilePath(scope, projectRoot);
	const normalized = normalizeRule(rule, scope);
	if (!normalized) throw new Error("Hook 规则无效：需要合法的 event 与非空 command");
	return withFileLock(filePath, () => {
		const doc = readRawDocument(filePath, true);
		doc.hooks.push(serializeRule(normalized));
		writeDocument(filePath, doc);
		return { scope, index: doc.hooks.length - 1, filePath, rule: normalized };
	});
}

export function updateHookRule(
	scope: HookScope,
	projectRoot: string | null | undefined,
	index: number,
	patch: Partial<HookRule>,
): HookRule {
	const filePath = getHooksFilePath(scope, projectRoot);
	return withFileLock(filePath, () => {
		const doc = readRawDocument(filePath, true);
		const rawItem = doc.hooks[index];
		const existing = normalizeRule(rawItem, scope);
		if (!existing) throw new Error("目标 Hook 不存在");
		const merged = normalizeRule({ ...existing, ...patch }, scope);
		if (!merged) throw new Error("修改后的 Hook 规则无效");
		const nextRaw: Record<string, unknown> = isPlainObject(rawItem) ? { ...rawItem } : {};
		for (const key of KNOWN_RULE_KEYS) delete nextRaw[key];
		Object.assign(nextRaw, serializeRule(merged));
		doc.hooks[index] = nextRaw;
		writeDocument(filePath, doc);
		return merged;
	});
}

export function toggleHookRule(scope: HookScope, projectRoot: string | null | undefined, index: number): boolean {
	const filePath = getHooksFilePath(scope, projectRoot);
	return withFileLock(filePath, () => {
		const doc = readRawDocument(filePath, true);
		const rawItem = doc.hooks[index];
		const existing = normalizeRule(rawItem, scope);
		if (!existing) throw new Error("目标 Hook 不存在");
		const nextEnabled = existing.enabled === false;
		const nextRaw: Record<string, unknown> = isPlainObject(rawItem) ? rawItem : {};
		nextRaw.enabled = nextEnabled;
		doc.hooks[index] = nextRaw;
		writeDocument(filePath, doc);
		return nextEnabled;
	});
}

export function deleteHookRule(scope: HookScope, projectRoot: string | null | undefined, index: number): void {
	const filePath = getHooksFilePath(scope, projectRoot);
	withFileLock(filePath, () => {
		const doc = readRawDocument(filePath, true);
		if (index < 0 || index >= doc.hooks.length || !normalizeRule(doc.hooks[index], scope)) {
			throw new Error("目标 Hook 不存在");
		}
		doc.hooks.splice(index, 1);
		writeDocument(filePath, doc);
	});
}

export function moveHookRuleScope(
	fromScope: HookScope,
	projectRoot: string | null | undefined,
	index: number,
): StoredHookEntry {
	const toScope: HookScope = fromScope === "project" ? "global" : "project";
	const fromFile = getHooksFilePath(fromScope, projectRoot);
	const toFile = getHooksFilePath(toScope, projectRoot);
	return withFileLocks([fromFile, toFile], () => {
		const fromDoc = readRawDocument(fromFile, true);
		const rawItem = fromDoc.hooks[index];
		const target = normalizeRule(rawItem, fromScope);
		if (!target) throw new Error("目标 Hook 不存在");
		const toDoc = readRawDocument(toFile, true);
		const movedRaw: Record<string, unknown> = isPlainObject(rawItem) ? { ...rawItem } : serializeRule(target);
		toDoc.hooks.push(movedRaw);
		writeDocument(toFile, toDoc);
		fromDoc.hooks.splice(index, 1);
		writeDocument(fromFile, fromDoc);
		const movedRule = normalizeRule(movedRaw, toScope);
		if (!movedRule) throw new Error("Hook 规则无效");
		return { scope: toScope, index: toDoc.hooks.length - 1, filePath: toFile, rule: movedRule };
	});
}
