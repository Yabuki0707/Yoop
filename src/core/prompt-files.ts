import fs from "node:fs";
import path from "node:path";
import { ensureDir } from "./paths.js";
import type { PromptModuleType, TieredBanWords } from "./types.js";

interface CacheEntry {
	mtimeMs: number;
	size: number;
	data: Record<string, unknown>;
}

const jsonFileCache = new Map<string, CacheEntry>();

export function readJsonHot(filePath: string): Record<string, unknown> | null {
	try {
		const stat = fs.statSync(filePath);
		const cached = jsonFileCache.get(filePath);
		if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
			return cached.data;
		}
		const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as unknown;
		if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
			jsonFileCache.delete(filePath);
			return null;
		}
		const data = parsed as Record<string, unknown>;
		jsonFileCache.set(filePath, { mtimeMs: stat.mtimeMs, size: stat.size, data });
		return data;
	} catch {
		jsonFileCache.delete(filePath);
		return null;
	}
}

export function clearJsonCache(filePath: string): void {
	jsonFileCache.delete(filePath);
}

export interface RawJsonRecord {
	id: string;
	filePath: string;
	data: Record<string, unknown>;
}

export function loadJsonDirHot(dir: string): RawJsonRecord[] {
	if (!fs.existsSync(dir)) return [];
	const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
	const activeSet = new Set<string>();
	const results: RawJsonRecord[] = [];
	for (const f of files) {
		const filePath = path.join(dir, f);
		activeSet.add(filePath);
		const data = readJsonHot(filePath);
		if (!data) continue;
		const rawId = data.id;
		const id = typeof rawId === "string" && rawId.trim() ? rawId.trim() : f.slice(0, -5);
		results.push({ id, filePath, data });
	}
	const resolvedDir = path.resolve(dir);
	for (const key of jsonFileCache.keys()) {
		if (path.dirname(key) === resolvedDir && !activeSet.has(key)) {
			jsonFileCache.delete(key);
		}
	}
	results.sort((a, b) => {
		const oa = typeof a.data.order === "number" ? a.data.order : 999;
		const ob = typeof b.data.order === "number" ? b.data.order : 999;
		return oa - ob || a.id.localeCompare(b.id);
	});
	return results;
}

export function seedJsonDir(srcDir: string, dstDir: string): void {
	ensureDir(dstDir);
	if (!fs.existsSync(srcDir)) return;
	for (const f of fs.readdirSync(srcDir)) {
		if (!f.endsWith(".json")) continue;
		const dst = path.join(dstDir, f);
		if (!fs.existsSync(dst)) {
			fs.copyFileSync(path.join(srcDir, f), dst);
		}
	}
}

export function asString(v: unknown, fallback = ""): string {
	return typeof v === "string" ? v : fallback;
}

export function asStringArray(v: unknown): string[] {
	if (!Array.isArray(v)) return [];
	return v.map((item) => String(item).trim()).filter(Boolean);
}

export function asTieredWords(v: unknown): TieredBanWords {
	if (!v || typeof v !== "object" || Array.isArray(v)) {
		return { strict: [], repeat: [], frequent: [] };
	}
	const obj = v as Record<string, unknown>;
	return {
		strict: asStringArray(obj.strict),
		repeat: asStringArray(obj.repeat),
		frequent: asStringArray(obj.frequent),
	};
}

export function asModuleType(v: unknown): PromptModuleType {
	if (v === "ban-words" || v === "ban-words-preset") return v;
	return "prompt";
}
