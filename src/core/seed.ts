import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ensureDir, getYoopPaths, writeJsonAtomic } from "./paths.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PACKAGE_JSON_FILE = path.resolve(__dirname, "..", "..", "package.json");

export interface SeedFile {
	relPath: string;
	srcPath: string;
}

interface SeedState {
	version: string;
	files: Record<string, string>;
	preserved: Record<string, string>;
}

export interface SeedSyncSummary {
	version: string;
	seeded: string[];
	updated: string[];
	preserved: string[];
}

let cachedSeedVersion: string | null = null;

function getSeedVersion(): string {
	if (cachedSeedVersion !== null) return cachedSeedVersion;
	const parsed = JSON.parse(fs.readFileSync(PACKAGE_JSON_FILE, "utf8")) as { version?: unknown };
	if (typeof parsed.version !== "string" || !parsed.version.trim()) {
		throw new Error(`package.json 缺少 version：${PACKAGE_JSON_FILE}`);
	}
	cachedSeedVersion = parsed.version;
	return cachedSeedVersion;
}

function hashFile(filePath: string): string {
	return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

function readStringMap(raw: unknown): Record<string, string> {
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
	const out: Record<string, string> = {};
	for (const [key, value] of Object.entries(raw)) {
		if (typeof value === "string") out[key] = value;
	}
	return out;
}

function loadSeedState(filePath: string): SeedState {
	if (!fs.existsSync(filePath)) return { version: "", files: {}, preserved: {} };
	try {
		const raw = JSON.parse(fs.readFileSync(filePath, "utf8")) as Record<string, unknown>;
		if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { version: "", files: {}, preserved: {} };
		return {
			version: typeof raw.version === "string" ? raw.version : "",
			files: readStringMap(raw.files),
			preserved: readStringMap(raw.preserved),
		};
	} catch {
		return { version: "", files: {}, preserved: {} };
	}
}

function sameStringMap(a: Record<string, string>, b: Record<string, string>): boolean {
	const aKeys = Object.keys(a);
	const bKeys = Object.keys(b);
	if (aKeys.length !== bKeys.length) return false;
	return aKeys.every((key) => b[key] === a[key]);
}

const pendingPreserved: string[] = [];

export function takeSeedPreservedFiles(): string[] {
	const out = pendingPreserved.splice(0, pendingPreserved.length);
	return out;
}

export function syncSeedFiles(entries: readonly SeedFile[]): SeedSyncSummary {
	const version = getSeedVersion();
	const home = getYoopPaths().home;
	const stateFile = path.join(home, "seed-state.json");
	const state = loadSeedState(stateFile);
	const nextFiles: Record<string, string> = { ...state.files };
	const nextPreserved: Record<string, string> = { ...state.preserved };
	const summary: SeedSyncSummary = { version, seeded: [], updated: [], preserved: [] };

	for (const entry of entries) {
		const srcHash = hashFile(entry.srcPath);
		const dstPath = path.join(home, entry.relPath);
		ensureDir(path.dirname(dstPath));
		if (!fs.existsSync(dstPath)) {
			fs.copyFileSync(entry.srcPath, dstPath);
			nextFiles[entry.relPath] = srcHash;
			delete nextPreserved[entry.relPath];
			summary.seeded.push(entry.relPath);
			continue;
		}
		const dstStat = fs.statSync(dstPath);
		if (!dstStat.isFile()) {
			nextFiles[entry.relPath] = srcHash;
			summary.preserved.push(entry.relPath);
			pendingPreserved.push(entry.relPath);
			continue;
		}
		const dstHash = hashFile(dstPath);
		if (dstHash === srcHash) {
			nextFiles[entry.relPath] = srcHash;
			delete nextPreserved[entry.relPath];
			continue;
		}
		const previousSeedHash = state.files[entry.relPath];
		if (previousSeedHash && dstHash === previousSeedHash) {
			fs.copyFileSync(entry.srcPath, dstPath);
			nextFiles[entry.relPath] = srcHash;
			delete nextPreserved[entry.relPath];
			summary.updated.push(entry.relPath);
			continue;
		}
		nextFiles[entry.relPath] = srcHash;
		const alreadyNotified = state.preserved[entry.relPath] === dstHash;
		nextPreserved[entry.relPath] = dstHash;
		if (!alreadyNotified) {
			summary.preserved.push(entry.relPath);
			pendingPreserved.push(entry.relPath);
		}
	}

	if (
		state.version !== version ||
		!sameStringMap(state.files, nextFiles) ||
		!sameStringMap(state.preserved, nextPreserved)
	) {
		writeJsonAtomic(stateFile, { version, files: nextFiles, preserved: nextPreserved });
	}
	return summary;
}
