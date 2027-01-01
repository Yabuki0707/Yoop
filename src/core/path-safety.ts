import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const UNICODE_SPACES = /[\u00A0\u2000-\u200A\u202F\u205F\u3000]/g;

function normalizeWindowsShellPath(filePath: string): string {
	if (!filePath.startsWith("/") || filePath.startsWith("//") || filePath.includes("\\")) return filePath;
	const match = filePath.match(/^\/(?:mnt\/|cygdrive\/)?([a-z])(?:\/(.*))?$/i);
	if (!match) return filePath;
	const suffix = match[2]?.replaceAll("/", "\\");
	return `${match[1]!.toUpperCase()}:\\${suffix ?? ""}`;
}

function normalizeInputPath(input: string): string {
	let normalized = input.replace(UNICODE_SPACES, " ");
	if (normalized.startsWith("@")) normalized = normalized.slice(1);
	if (process.platform === "win32") normalized = normalizeWindowsShellPath(normalized);
	if (normalized === "~") return os.homedir();
	if (normalized.startsWith("~/") || (process.platform === "win32" && normalized.startsWith("~\\"))) {
		return path.join(os.homedir(), normalized.slice(2));
	}
	if (/^file:\/\//.test(normalized)) return fileURLToPath(normalized);
	return normalized;
}

export function resolveToolPath(inputPath: unknown, projectRoot: string): string | null {
	if (!inputPath || typeof inputPath !== "string") return null;
	let normalized: string;
	let root: string;
	try {
		normalized = normalizeInputPath(inputPath);
		root = path.resolve(normalizeInputPath(projectRoot));
	} catch {
		return null;
	}
	return path.isAbsolute(normalized) ? path.resolve(normalized) : path.resolve(root, normalized);
}

function resolveRealPath(absPath: string, depth = 0): string {
	try {
		return fs.realpathSync.native(absPath);
	} catch {
		// path may not exist yet or may be a dangling symlink
	}
	if (depth < 16) {
		try {
			if (fs.lstatSync(absPath).isSymbolicLink()) {
				const target = fs.readlinkSync(absPath);
				return resolveRealPath(path.resolve(path.dirname(absPath), target), depth + 1);
			}
		} catch {
			// not a symlink or missing; climb to nearest existing ancestor below
		}
	}
	const parent = path.dirname(absPath);
	if (parent === absPath) return absPath;
	return path.join(resolveRealPath(parent, depth), path.basename(absPath));
}

export function isPathInside(targetPath: string, rootDir: string): boolean {
	const absTarget = resolveRealPath(path.resolve(targetPath));
	const absRoot = resolveRealPath(path.resolve(rootDir));
	const rel = path.relative(absRoot, absTarget);
	return rel === "" || (rel !== ".." && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
}
