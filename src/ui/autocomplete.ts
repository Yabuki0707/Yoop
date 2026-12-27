import fs from "node:fs";
import path from "node:path";
import type { PiTuiModule } from "../agent/pi-bridge.js";

const SKIP_DIRS = new Set([".git", "node_modules", "dist", ".next", ".turbo"]);
const SKIP_YOOP_SUBDIRS = new Set(["sessions", "mailbox", "tmp"]);
const MAX_INDEX_FILES = 600;

interface ScannedEntry {
	relPath: string;
	name: string;
	isDir: boolean;
}

function scanProjectFiles(projectRoot: string): ScannedEntry[] {
	const root = path.resolve(projectRoot);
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

export function extractAtMentionPrefix(textBeforeCursor: string): { prefix: string; query: string; quoted: boolean } | null {
	const quotedMatch = textBeforeCursor.match(/(?:^|[\s([{"'`])@"([^"]*)$/);
	if (quotedMatch) {
		return { prefix: `@"${quotedMatch[1] ?? ""}`, query: quotedMatch[1] ?? "", quoted: true };
	}
	const plainMatch = textBeforeCursor.match(/(?:^|[\s([{"'`])@([^\s@]*)$/);
	if (plainMatch) {
		return { prefix: `@${plainMatch[1] ?? ""}`, query: plainMatch[1] ?? "", quoted: false };
	}
	return null;
}

function scoreEntry(entry: ScannedEntry, query: string): number {
	if (!query) return entry.isDir ? 20 : 10;
	const q = query.toLowerCase();
	const nameL = entry.name.toLowerCase();
	const relL = entry.relPath.toLowerCase();
	let score = 0;
	if (nameL === q) score = 100;
	else if (nameL.startsWith(q)) score = 80;
	else if (nameL.includes(q)) score = 60;
	else if (relL.includes(q)) score = 40;
	else {
		// Subsequence fuzzy match
		let qi = 0;
		for (let i = 0; i < relL.length && qi < q.length; i++) {
			if (relL[i] === q[qi]) qi++;
		}
		if (qi === q.length) score = 20;
	}
	if (score > 0 && !entry.isDir) score += 5;
	return score;
}

export function getAtFileSuggestions(
	projectRoot: string,
	query: string,
	quoted: boolean,
	limit = 16,
): Array<{ value: string; label: string; description: string }> {
	const entries = scanProjectFiles(projectRoot);
	const scored = entries
		.map((entry) => ({ entry, score: scoreEntry(entry, query) }))
		.filter((item) => item.score > 0)
		.sort((a, b) => b.score - a.score || a.entry.relPath.length - b.entry.relPath.length || a.entry.relPath.localeCompare(b.entry.relPath))
		.slice(0, limit);

	return scored.map(({ entry }) => {
		const displayPath = entry.isDir ? `${entry.relPath}/` : entry.relPath;
		const needsQuotes = quoted || /\s/.test(displayPath);
		const value = needsQuotes ? `@"${displayPath}"` : `@${displayPath}`;
		return {
			value,
			label: entry.isDir ? `${entry.name}/` : entry.name,
			description: displayPath,
		};
	});
}

export function createYoopAutocompleteProvider(
	tuiLib: PiTuiModule,
	commands: Array<{ name: string; description: string }>,
	getProjectRoot: () => string,
): unknown {
	const baseDir = getProjectRoot();
	const fallback = new tuiLib.CombinedAutocompleteProvider(commands, baseDir) as {
		getSuggestions(
			lines: string[],
			cursorLine: number,
			cursorCol: number,
			options: { signal: AbortSignal; force?: boolean },
		): Promise<{ items: Array<{ value: string; label: string; description?: string }>; prefix: string } | null>;
		applyCompletion(
			lines: string[],
			cursorLine: number,
			cursorCol: number,
			item: { value: string; label: string; description?: string },
			prefix: string,
		): { lines: string[]; cursorLine: number; cursorCol: number };
		shouldTriggerFileCompletion?(lines: string[], cursorLine: number, cursorCol: number): boolean;
	};

	return {
		async getSuggestions(
			lines: string[],
			cursorLine: number,
			cursorCol: number,
			options: { signal: AbortSignal; force?: boolean },
		) {
			const currentLine = lines[cursorLine] ?? "";
			const before = currentLine.slice(0, cursorCol);
			const atMatch = extractAtMentionPrefix(before);
			if (atMatch) {
				const root = getProjectRoot();
				const items = getAtFileSuggestions(root, atMatch.query, atMatch.quoted);
				if (items.length === 0) return null;
				return { items, prefix: atMatch.prefix };
			}
			return await fallback.getSuggestions(lines, cursorLine, cursorCol, options);
		},
		applyCompletion(
			lines: string[],
			cursorLine: number,
			cursorCol: number,
			item: { value: string; label: string; description?: string },
			prefix: string,
		) {
			const result = fallback.applyCompletion(lines, cursorLine, cursorCol, item, prefix);
			if (prefix.startsWith("@") && !item.value.endsWith("/")) {
				const line = result.lines[result.cursorLine] ?? "";
				const after = line.slice(result.cursorCol);
				if (!after.startsWith(" ")) {
					const nextLine = `${line.slice(0, result.cursorCol)} ${after}`;
					const nextLines = [...result.lines];
					nextLines[result.cursorLine] = nextLine;
					return { lines: nextLines, cursorLine: result.cursorLine, cursorCol: result.cursorCol + 1 };
				}
			}
			return result;
		},
		shouldTriggerFileCompletion(lines: string[], cursorLine: number, cursorCol: number): boolean {
			const currentLine = lines[cursorLine] ?? "";
			const before = currentLine.slice(0, cursorCol);
			if (extractAtMentionPrefix(before)) return true;
			return fallback.shouldTriggerFileCompletion ? fallback.shouldTriggerFileCompletion(lines, cursorLine, cursorCol) : true;
		},
	};
}
