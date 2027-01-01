import fs from "node:fs";
import path from "node:path";

const SKIP_DIRS = new Set([".git", "node_modules", "dist", ".next", ".turbo"]);
const SKIP_YOOP_SUBDIRS = new Set(["sessions", "mailbox", "tmp", "checkpoints"]);
const MAX_INDEX_FILES = 600;
const INDEX_TTL_MS = 2000;

export interface ScannedEntry {
	relPath: string;
	name: string;
	isDir: boolean;
}

interface CacheEntry {
	scannedAt: number;
	entries: ScannedEntry[];
}

const cache = new Map<string, CacheEntry>();

function scanProjectFiles(root: string): ScannedEntry[] {
	if (!fs.existsSync(root)) return [];
	const out: ScannedEntry[] = [];

	const walk = (dir: string, relPrefix: string, depth: number): void => {
		if (out.length >= MAX_INDEX_FILES || depth > 6) return;
		let entries: fs.Dirent[];
		try {
			entries = fs.readdirSync(dir, { withFileTypes: true });
		} catch {
			return;
		}
		entries.sort((a, b) => a.name.localeCompare(b.name));
		for (const entry of entries) {
			if (out.length >= MAX_INDEX_FILES) break;
			const isDir = entry.isDirectory();
			if (isDir) {
				if (SKIP_DIRS.has(entry.name)) continue;
				if (relPrefix === ".yoop" && SKIP_YOOP_SUBDIRS.has(entry.name)) continue;
			}
			const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
			out.push({ relPath: rel, name: entry.name, isDir });
			if (isDir) {
				walk(path.join(dir, entry.name), rel, depth + 1);
			}
		}
	};

	walk(root, "", 0);
	return out;
}

export function getProjectFileEntries(projectRoot: string): readonly ScannedEntry[] {
	const root = path.resolve(projectRoot);
	const now = Date.now();
	const cached = cache.get(root);
	if (cached && now - cached.scannedAt < INDEX_TTL_MS) return cached.entries;
	const entries = scanProjectFiles(root);
	cache.set(root, { scannedAt: now, entries });
	return entries;
}

export function invalidateProjectFileIndex(projectRoot?: string | undefined): void {
	if (projectRoot === undefined) {
		cache.clear();
		return;
	}
	cache.delete(path.resolve(projectRoot));
}
