import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getSharedAgentsSkillsDir, getYoopHome, getYoopPaths, PROJECT_DIR_NAME } from "./paths.js";
import { syncSeedFiles, type SeedFile } from "./seed.js";
import type { SkillRecord, SkillSource } from "./types.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SEED_SKILLS_DIR = path.resolve(__dirname, "..", "..", "data", "skills");
const SKIP_DIRS = new Set([".git", "node_modules", ".DS_Store"]);

export interface ParsedSkillFrontmatter {
	name: string;
	description: string;
	disableModelInvocation: boolean;
}

function unquoteYaml(val: string): string {
	const trimmed = val.trim();
	if (
		(trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) ||
		(trimmed.startsWith("'") && trimmed.endsWith("'") && trimmed.length >= 2)
	) {
		return trimmed.slice(1, -1);
	}
	return trimmed;
}

export function parseSkillFrontmatter(markdown: string): ParsedSkillFrontmatter {
	const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
	if (!match) {
		return { name: "", description: "", disableModelInvocation: false };
	}
	const lines = (match[1] ?? "").split(/\r?\n/);
	const fields: Record<string, string> = {};

	let i = 0;
	while (i < lines.length) {
		const line = lines[i] ?? "";
		const kv = line.match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
		if (!kv) {
			i++;
			continue;
		}
		const key = kv[1] ?? "";
		const rest = (kv[2] ?? "").trim();
		if (rest === ">" || rest === ">-" || rest === "|" || rest === "|-") {
			const isFolded = rest.startsWith(">");
			const buf: string[] = [];
			i++;
			while (i < lines.length) {
				const next = lines[i] ?? "";
				if (/^[ \t]+/.test(next)) {
					buf.push(next.trim());
					i++;
				} else if (next.trim() === "") {
					buf.push("");
					i++;
				} else {
					break;
				}
			}
			fields[key] = (isFolded ? buf.filter(Boolean).join(" ") : buf.join("\n")).trim();
		} else {
			fields[key] = unquoteYaml(rest);
			i++;
		}
	}

	const disableRaw = (fields["disable-model-invocation"] ?? "").toLowerCase();
	return {
		name: (fields.name ?? "").trim(),
		description: (fields.description ?? "").trim(),
		disableModelInvocation: disableRaw === "true" || disableRaw === "yes",
	};
}

const initializedHomes = new Set<string>();

function collectSeedSkillFiles(srcDir: string, relPrefix: string, out: SeedFile[]): void {
	if (!fs.existsSync(srcDir)) return;
	for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
		const srcPath = path.join(srcDir, entry.name);
		const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
		if (entry.isDirectory()) collectSeedSkillFiles(srcPath, rel, out);
		else if (entry.isFile()) out.push({ relPath: `skills/${rel}`, srcPath });
	}
}

export function ensureDefaultSkills(): void {
	const home = getYoopHome();
	if (initializedHomes.has(home)) return;
	const entries: SeedFile[] = [];
	collectSeedSkillFiles(SEED_SKILLS_DIR, "", entries);
	syncSeedFiles(entries);
	initializedHomes.add(home);
}

function loadSkillFile(filePath: string, baseDir: string, source: SkillSource): SkillRecord | null {
	try {
		const raw = fs.readFileSync(filePath, "utf8");
		const fm = parseSkillFrontmatter(raw);
		const fallbackName = path.basename(filePath).toLowerCase() === "skill.md"
			? path.basename(baseDir)
			: path.basename(filePath, ".md");
		const name = fm.name || fallbackName;
		if (!name) return null;
		return {
			name,
			description: fm.description,
			filePath: path.resolve(filePath),
			baseDir: path.resolve(baseDir),
			source,
			readOnly: source === "shared",
			disableModelInvocation: fm.disableModelInvocation,
		};
	} catch {
		return null;
	}
}

export function scanSkillsDir(dir: string, source: SkillSource): SkillRecord[] {
	if (!dir || !fs.existsSync(dir)) return [];
	const results: SkillRecord[] = [];
	const rootSkill = path.join(dir, "SKILL.md");
	if (fs.existsSync(rootSkill)) {
		const rec = loadSkillFile(rootSkill, dir, source);
		return rec ? [rec] : [];
	}

	const walk = (curDir: string, isRoot: boolean): void => {
		let entries: fs.Dirent[];
		try {
			entries = fs.readdirSync(curDir, { withFileTypes: true });
		} catch {
			return;
		}
		for (const entry of entries) {
			if (SKIP_DIRS.has(entry.name) || entry.name.startsWith(".")) continue;
			const full = path.join(curDir, entry.name);
			if (entry.isDirectory()) {
				const skillMd = path.join(full, "SKILL.md");
				if (fs.existsSync(skillMd)) {
					const rec = loadSkillFile(skillMd, full, source);
					if (rec) results.push(rec);
				} else {
					walk(full, false);
				}
			} else if (isRoot && entry.isFile() && entry.name.endsWith(".md")) {
				const rec = loadSkillFile(full, curDir, source);
				if (rec) results.push(rec);
			}
		}
	};

	walk(dir, true);
	return results;
}

export function getProjectSkillsDir(projectRoot: string): string {
	return path.join(path.resolve(projectRoot), PROJECT_DIR_NAME, "skills");
}

export function getAllowedSkillReadRoots(projectRoot?: string | undefined): string[] {
	const roots: string[] = [];
	if (projectRoot) roots.push(getProjectSkillsDir(projectRoot));
	roots.push(path.resolve(getYoopPaths().skillsDir));
	roots.push(path.resolve(getSharedAgentsSkillsDir()));
	return roots;
}

interface SkillsCacheEntry {
	rootSignature: string;
	fileSignature: string;
	records: SkillRecord[];
}

const skillsCache = new Map<string, SkillsCacheEntry>();

function statSignature(filePaths: readonly string[]): string {
	return filePaths
		.map((filePath) => {
			try {
				const stat = fs.statSync(filePath);
				return `${filePath}:${stat.mtimeMs}:${stat.size}`;
			} catch {
				return `${filePath}:-`;
			}
		})
		.join("|");
}

export function listSkills(projectRoot?: string | undefined): SkillRecord[] {
	ensureDefaultSkills();
	const sources: Array<{ dir: string; source: SkillSource }> = [];
	if (projectRoot) {
		sources.push({ dir: getProjectSkillsDir(projectRoot), source: "project" });
	}
	sources.push({ dir: getYoopPaths().skillsDir, source: "global" });
	sources.push({ dir: getSharedAgentsSkillsDir(), source: "shared" });
	const cacheKey = sources.map((s) => `${s.source}:${path.resolve(s.dir)}`).join("|");
	const rootSignature = statSignature(sources.map((s) => path.resolve(s.dir)));
	const cached = skillsCache.get(cacheKey);
	if (cached && cached.rootSignature === rootSignature) {
		const fileSignature = statSignature(cached.records.map((r) => r.filePath));
		if (fileSignature === cached.fileSignature) return cached.records;
	}

	const byName = new Map<string, SkillRecord>();
	for (const { dir, source } of sources) {
		for (const skill of scanSkillsDir(dir, source)) {
			if (!byName.has(skill.name)) {
				byName.set(skill.name, skill);
			}
		}
	}
	const records = [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
	skillsCache.set(cacheKey, {
		rootSignature,
		fileSignature: statSignature(records.map((r) => r.filePath)),
		records,
	});
	return records;
}

export function readSkillContent(skill: SkillRecord): string {
	if (!fs.existsSync(skill.filePath)) return "";
	return fs.readFileSync(skill.filePath, "utf8");
}

function escapeXml(text: string): string {
	return text
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;");
}

export function formatSkillsPromptSection(
	skills: readonly SkillRecord[],
	disabledSkills?: readonly string[] | undefined,
): string {
	const disabledSet = new Set(disabledSkills ?? []);
	const active = skills.filter((s) => !s.disableModelInvocation && !disabledSet.has(s.name));
	if (active.length === 0) return "";

	const items = active.map(
		(s) =>
			`  <skill>\n` +
			`    <name>${escapeXml(s.name)}</name>\n` +
			`    <description>${escapeXml(s.description || s.name)}</description>\n` +
			`    <location>${escapeXml(s.filePath)}</location>\n` +
			`  </skill>`,
	);

	return [
		"以下技能（Skills）可按需启用。当用户任务匹配某项技能的描述时，必须先用 `read` 工具读取对应 `<location>` 的 `SKILL.md` 获取完整步骤与约束，再按其指引执行：",
		"<available_skills>",
		...items,
		"</available_skills>",
	].join("\n");
}
