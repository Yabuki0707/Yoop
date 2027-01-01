import fs from "node:fs";
import path from "node:path";
import { withFileLock } from "./file-lock.js";
import { ensurePrivateAgentDir, getPiAgentDir, getYoopPaths, readJsonSafe, writeJsonAtomic } from "./paths.js";

export interface PiImportResult {
	authAdded: string[];
	authSkipped: string[];
	modelsAdded: string[];
	modelsSkipped: string[];
	warnings: string[];
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
	return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function readJsonFile(filePath: string, label: string, warnings: string[]): unknown | undefined {
	if (!fs.existsSync(filePath)) return undefined;
	try {
		return JSON.parse(fs.readFileSync(filePath, "utf8")) as unknown;
	} catch (err) {
		warnings.push(`${label} 解析失败，已跳过：${err instanceof Error ? err.message : String(err)}`);
		return undefined;
	}
}

function mergeAuth(result: PiImportResult): void {
	const files = getYoopPaths();
	const source = path.join(getPiAgentDir(), "auth.json");
	const target = path.join(files.agentDir, "auth.json");
	const imported = readJsonFile(source, "Pi auth.json", result.warnings);
	if (imported === undefined) return;
	if (!isPlainObject(imported)) {
		result.warnings.push("Pi auth.json 顶层必须是对象，已跳过");
		return;
	}
	const existing = readJsonSafe<unknown>(target, {});
	const existingMap = isPlainObject(existing) ? existing : {};
	const next: Record<string, unknown> = { ...existingMap };
	for (const [providerId, credential] of Object.entries(imported)) {
		if (!isPlainObject(credential)) {
			result.warnings.push(`Pi auth.json 的厂商 ${providerId} 凭据无效，已跳过`);
			continue;
		}
		if (Object.prototype.hasOwnProperty.call(existingMap, providerId)) {
			result.authSkipped.push(providerId);
			continue;
		}
		next[providerId] = credential;
		result.authAdded.push(providerId);
	}
	if (result.authAdded.length === 0) return;
	ensurePrivateAgentDir();
	withFileLock(target, () => writeJsonAtomic(target, next, { mode: 0o600 }));
}

function mergeModels(result: PiImportResult): void {
	const files = getYoopPaths();
	const source = path.join(getPiAgentDir(), "models.json");
	const target = path.join(files.agentDir, "models.json");
	const imported = readJsonFile(source, "Pi models.json", result.warnings);
	if (imported === undefined) return;
	if (!isPlainObject(imported) || !isPlainObject(imported.providers)) {
		result.warnings.push("Pi models.json 缺少 providers 对象，已跳过");
		return;
	}
	const existing = readJsonSafe<unknown>(target, {});
	const existingTop = isPlainObject(existing) ? existing : {};
	const existingProviders = isPlainObject(existingTop.providers) ? existingTop.providers : {};
	const nextProviders: Record<string, unknown> = { ...existingProviders };
	for (const [providerId, config] of Object.entries(imported.providers)) {
		if (!isPlainObject(config)) {
			result.warnings.push(`Pi models.json 的厂商 ${providerId} 配置无效，已跳过`);
			continue;
		}
		if (Object.prototype.hasOwnProperty.call(existingProviders, providerId)) {
			result.modelsSkipped.push(providerId);
			continue;
		}
		nextProviders[providerId] = config;
		result.modelsAdded.push(providerId);
	}
	if (result.modelsAdded.length === 0) return;
	const next: Record<string, unknown> = { ...imported, ...existingTop, providers: nextProviders };
	ensurePrivateAgentDir();
	withFileLock(target, () => writeJsonAtomic(target, next, { mode: 0o600 }));
}

export function importFromPiAgent(): PiImportResult {
	const result: PiImportResult = {
		authAdded: [],
		authSkipped: [],
		modelsAdded: [],
		modelsSkipped: [],
		warnings: [],
	};
	const piDir = getPiAgentDir();
	const hasAuth = fs.existsSync(path.join(piDir, "auth.json"));
	const hasModels = fs.existsSync(path.join(piDir, "models.json"));
	if (!hasAuth && !hasModels) {
		result.warnings.push(`未找到可导入的 Pi 配置（${piDir} 下没有 auth.json / models.json）`);
		return result;
	}
	mergeAuth(result);
	mergeModels(result);
	return result;
}
