import path from "node:path";
import { withFileLock } from "./file-lock.js";
import { getYoopPaths, normalizeComparablePath, readJsonSafe, writeJsonAtomic } from "./paths.js";

interface TrustedProjectEntry {
	root: string;
	trustedAt: string;
}

function loadTrustedProjects(): TrustedProjectEntry[] {
	const raw = readJsonSafe<unknown>(getYoopPaths().trustedProjectsFile, null);
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
	const list = (raw as { projects?: unknown }).projects;
	if (!Array.isArray(list)) return [];
	return list.filter((item): item is TrustedProjectEntry => {
		if (!item || typeof item !== "object" || Array.isArray(item)) return false;
		const rec = item as Partial<TrustedProjectEntry>;
		return typeof rec.root === "string" && rec.root.length > 0 && typeof rec.trustedAt === "string";
	});
}

export function isProjectHooksTrusted(projectRoot: string): boolean {
	const key = normalizeComparablePath(projectRoot);
	return loadTrustedProjects().some((entry) => normalizeComparablePath(entry.root) === key);
}

export function trustProjectHooks(projectRoot: string): void {
	const abs = path.resolve(projectRoot);
	const file = getYoopPaths().trustedProjectsFile;
	withFileLock(file, () => {
		const key = normalizeComparablePath(abs);
		const next = loadTrustedProjects().filter((entry) => normalizeComparablePath(entry.root) !== key);
		next.push({ root: abs, trustedAt: new Date().toISOString() });
		writeJsonAtomic(file, { projects: next });
	});
}

export function listTrustedProjects(): string[] {
	return loadTrustedProjects().map((entry) => entry.root);
}
