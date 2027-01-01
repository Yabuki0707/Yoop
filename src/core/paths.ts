import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile, execFileSync } from "node:child_process";
import { withFileLock } from "./file-lock.js";
import { LANGUAGES, detectSystemLanguage } from "./i18n.js";
import type {
	GlobalSettings,
	LanguageCode,
	PermissionTier,
	ThinkingDisplayMode,
	ThinkingLevel,
	YoopPaths,
} from "./types.js";

export const PROJECT_DIR_NAME = ".yoop";

const LANGUAGE_CODES = new Set<string>(LANGUAGES.map((l) => l.code));
const PERMISSION_TIERS: readonly PermissionTier[] = ["readonly", "ask", "auto"];
const THINKING_LEVELS: readonly ThinkingLevel[] = ["off", "minimal", "low", "medium", "high", "xhigh"];
const THINKING_DISPLAY_MODES: readonly ThinkingDisplayMode[] = ["collapsed", "expanded", "hidden"];

const specialDirCache = new Map<"desktop" | "documents", string>();
const specialDirLoading = new Map<"desktop" | "documents", Promise<string>>();

function fallbackSpecialDir(kind: "desktop" | "documents"): string {
	return path.join(os.homedir(), kind === "desktop" ? "Desktop" : "Documents");
}

function resolveSpecialDirAsync(kind: "desktop" | "documents"): Promise<string> {
	const cached = specialDirCache.get(kind);
	if (cached) return Promise.resolve(cached);
	if (process.platform !== "win32") {
		const dir = fallbackSpecialDir(kind);
		specialDirCache.set(kind, dir);
		return Promise.resolve(dir);
	}
	const pending = specialDirLoading.get(kind);
	if (pending) return pending;
	const winName = kind === "desktop" ? "Desktop" : "MyDocuments";
	const promise = new Promise<string>((resolve) => {
		execFile(
			"powershell.exe",
			["-NoProfile", "-Command", `[Environment]::GetFolderPath('${winName}')`],
			{ encoding: "utf8" },
			(err, stdout) => {
				const out = !err && typeof stdout === "string" ? stdout.trim() : "";
				const dir = out && fs.existsSync(out) ? out : fallbackSpecialDir(kind);
				specialDirCache.set(kind, dir);
				specialDirLoading.delete(kind);
				resolve(dir);
			},
		);
	});
	specialDirLoading.set(kind, promise);
	return promise;
}

export async function preloadUserSpecialDirs(): Promise<void> {
	await Promise.all([resolveSpecialDirAsync("desktop"), resolveSpecialDirAsync("documents")]);
}

export function getYoopHome(): string {
	return process.env.YOOP_HOME ? path.resolve(process.env.YOOP_HOME) : path.join(os.homedir(), ".yoop");
}

export function getYoopPaths(): YoopPaths {
	const home = getYoopHome();
	return {
		home,
		agentDir: path.join(home, "agent"),
		promptsDir: path.join(home, "prompts"),
		identityPromptFile: path.join(home, "prompts", "identity.json"),
		subagentIdentityPromptFile: path.join(home, "prompts", "subagent-identity.json"),
		craftBasePromptFile: path.join(home, "prompts", "craft-base.json"),
		mainPromptsDir: path.join(home, "prompts", "main"),
		modulesDir: path.join(home, "prompts", "modules"),
		skillsDir: path.join(home, "skills"),
		tasteFile: path.join(home, "prompts", "taste.md"),
		settingsFile: path.join(home, "settings.json"),
		recentFile: path.join(home, "recent.json"),
		sessionsDir: path.join(home, "sessions"),
		sessionIndexFile: path.join(home, "sessions-index.json"),
		activeSessionsDir: path.join(home, "sessions-active"),
		mailboxDir: path.join(home, "mailbox"),
		tmpDir: path.join(home, "tmp"),
		hooksFile: path.join(home, "hooks.json"),
		hookScriptsDir: path.join(home, "hook-scripts"),
		trustedProjectsFile: path.join(home, "trusted-projects.json"),
		seedStateFile: path.join(home, "seed-state.json"),
	};
}

export function getSharedAgentsSkillsDir(): string {
	return process.env.YOOP_SHARED_SKILLS_DIR
		? path.resolve(process.env.YOOP_SHARED_SKILLS_DIR)
		: path.join(os.homedir(), ".agents", "skills");
}

export function getPiAgentDir(): string {
	return process.env.PI_CODING_AGENT_DIR
		? path.resolve(process.env.PI_CODING_AGENT_DIR)
		: path.join(os.homedir(), ".pi", "agent");
}

export function ensurePrivateAgentDir(): string {
	const dir = getYoopPaths().agentDir;
	fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
	fs.chmodSync(dir, 0o700);
	return dir;
}

export function resolveUserSpecialDir(kind: "desktop" | "documents"): string {
	const cached = specialDirCache.get(kind);
	if (cached) return cached;
	let resolved: string | null = null;
	if (process.platform === "win32") {
		const winName = kind === "desktop" ? "Desktop" : "MyDocuments";
		try {
			const out = execFileSync(
				"powershell.exe",
				["-NoProfile", "-Command", `[Environment]::GetFolderPath('${winName}')`],
				{ encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
			).trim();
			if (out && fs.existsSync(out)) resolved = out;
		} catch {
			// fall through to homedir-based directory
		}
	}
	const dir = resolved ?? fallbackSpecialDir(kind);
	specialDirCache.set(kind, dir);
	return dir;
}

export function normalizeComparablePath(filePath: string, platform: NodeJS.Platform = process.platform): string {
	const abs = path.resolve(filePath);
	return platform === "win32" ? abs.toLowerCase() : abs;
}

export function ensureDir(dir: string): string {
	fs.mkdirSync(dir, { recursive: true });
	return dir;
}

export function readJsonSafe<T>(filePath: string, fallback: T): T {
	try {
		if (!fs.existsSync(filePath)) return fallback;
		return JSON.parse(fs.readFileSync(filePath, "utf8")) as T;
	} catch {
		return fallback;
	}
}

export function writeJsonAtomic(filePath: string, data: unknown, options: { mode?: number | undefined } = {}): void {
	ensureDir(path.dirname(filePath));
	const tmp = `${filePath}.${process.pid}.tmp`;
	const payload = `${JSON.stringify(data, null, 2)}\n`;
	if (options.mode !== undefined) {
		fs.writeFileSync(tmp, payload, { encoding: "utf8", mode: options.mode });
	} else {
		fs.writeFileSync(tmp, payload, "utf8");
	}
	fs.renameSync(tmp, filePath);
}

function pickEnum<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
	return typeof value === "string" && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

function optionalString(value: unknown): string | undefined {
	return typeof value === "string" && value.length > 0 ? value : undefined;
}

function stringArray(value: unknown): string[] | undefined {
	if (!Array.isArray(value) || !value.every((v): v is string => typeof v === "string")) return undefined;
	return [...value];
}

export function parseGlobalSettings(raw: unknown, defaults: GlobalSettings): GlobalSettings {
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ...defaults };
	const obj = raw as Record<string, unknown>;
	const has = (key: string): boolean => Object.prototype.hasOwnProperty.call(obj, key);
	const objHas = (key: string): boolean => has(key) && obj[key] !== undefined;

	const uiLanguage =
		objHas("uiLanguage") && typeof obj.uiLanguage === "string" && LANGUAGE_CODES.has(obj.uiLanguage)
			? (obj.uiLanguage as LanguageCode)
			: defaults.uiLanguage;
	const defaultCotLanguage =
		objHas("defaultCotLanguage") && typeof obj.defaultCotLanguage === "string" && LANGUAGE_CODES.has(obj.defaultCotLanguage)
			? (obj.defaultCotLanguage as LanguageCode)
			: defaults.defaultCotLanguage;
	const defaultMainPrompt =
		objHas("defaultMainPrompt") && typeof obj.defaultMainPrompt === "string" && obj.defaultMainPrompt.trim()
			? obj.defaultMainPrompt
			: defaults.defaultMainPrompt;
	const defaultModules = objHas("defaultModules")
		? (stringArray(obj.defaultModules) ?? defaults.defaultModules)
		: defaults.defaultModules;
	const defaultPermission: PermissionTier = has("defaultPermission")
		? obj.defaultPermission === undefined
			? defaults.defaultPermission
			: pickEnum(obj.defaultPermission, PERMISSION_TIERS, "ask")
		: defaults.defaultPermission;
	const defaultProvider = has("defaultProvider") ? optionalString(obj.defaultProvider) : defaults.defaultProvider;
	const defaultModel = has("defaultModel") ? optionalString(obj.defaultModel) : defaults.defaultModel;
	const subagentProvider = has("subagentProvider") ? optionalString(obj.subagentProvider) : defaults.subagentProvider;
	const subagentModel = has("subagentModel") ? optionalString(obj.subagentModel) : defaults.subagentModel;
	const fallbackProvider = has("fallbackProvider") ? optionalString(obj.fallbackProvider) : defaults.fallbackProvider;
	const fallbackModel = has("fallbackModel") ? optionalString(obj.fallbackModel) : defaults.fallbackModel;
	const disabledSkills = has("disabledSkills") ? stringArray(obj.disabledSkills) : defaults.disabledSkills;
	const defaultThinkingLevel = objHas("defaultThinkingLevel")
		? pickEnum(obj.defaultThinkingLevel, THINKING_LEVELS, defaults.defaultThinkingLevel)
		: defaults.defaultThinkingLevel;
	const thinkingDisplay = objHas("thinkingDisplay")
		? pickEnum(obj.thinkingDisplay, THINKING_DISPLAY_MODES, defaults.thinkingDisplay)
		: defaults.thinkingDisplay;
	const autoCleanThinking =
		objHas("autoCleanThinking") && typeof obj.autoCleanThinking === "boolean"
			? obj.autoCleanThinking
			: defaults.autoCleanThinking;
	const identityArmorBreak =
		objHas("identityArmorBreak") && typeof obj.identityArmorBreak === "boolean"
			? obj.identityArmorBreak
			: defaults.identityArmorBreak;
	const externalEditor =
		objHas("externalEditor") && typeof obj.externalEditor === "string" && obj.externalEditor.trim()
			? obj.externalEditor
			: defaults.externalEditor;

	const next: GlobalSettings = {
		uiLanguage,
		defaultCotLanguage,
		defaultMainPrompt,
		defaultModules,
		defaultPermission,
		defaultThinkingLevel,
		thinkingDisplay,
		autoCleanThinking,
		identityArmorBreak,
		externalEditor,
	};
	if (defaultProvider !== undefined) next.defaultProvider = defaultProvider;
	if (defaultModel !== undefined) next.defaultModel = defaultModel;
	if (subagentProvider !== undefined) next.subagentProvider = subagentProvider;
	if (subagentModel !== undefined) next.subagentModel = subagentModel;
	if (fallbackProvider !== undefined) next.fallbackProvider = fallbackProvider;
	if (fallbackModel !== undefined) next.fallbackModel = fallbackModel;
	if (disabledSkills !== undefined) next.disabledSkills = disabledSkills;
	return next;
}

export function loadGlobalSettings(): GlobalSettings {
	const paths = getYoopPaths();
	const systemLang = detectSystemLanguage();
	const defaults: GlobalSettings = {
		uiLanguage: systemLang,
		defaultCotLanguage: systemLang,
		defaultMainPrompt: "anti-fish-bagu",
		defaultModules: [],
		defaultPermission: "ask",
		defaultProvider: undefined,
		defaultModel: undefined,
		subagentProvider: undefined,
		subagentModel: undefined,
		fallbackProvider: undefined,
		fallbackModel: undefined,
		disabledSkills: [],
		defaultThinkingLevel: "medium",
		thinkingDisplay: "collapsed",
		autoCleanThinking: false,
		identityArmorBreak: false,
		externalEditor: process.env.EDITOR || (process.platform === "win32" ? "notepad" : "vi"),
	};
	const saved = readJsonSafe<unknown>(paths.settingsFile, null);
	return parseGlobalSettings(saved, defaults);
}

export function updateGlobalSettings(patch: Partial<GlobalSettings>): GlobalSettings {
	const file = getYoopPaths().settingsFile;
	return withFileLock(file, () => {
		const current = loadGlobalSettings();
		const next = parseGlobalSettings({ ...current, ...patch }, current);
		writeJsonAtomic(file, next);
		return next;
	});
}

export function loadRecentProjects(): string[] {
	const list = readJsonSafe<unknown>(getYoopPaths().recentFile, []);
	if (!Array.isArray(list)) return [];
	return list.filter((p): p is string => typeof p === "string" && fs.existsSync(path.join(p, PROJECT_DIR_NAME)));
}

export function recordRecentProject(projectRoot: string): void {
	const file = getYoopPaths().recentFile;
	const abs = path.resolve(projectRoot);
	withFileLock(file, () => {
		const current = loadRecentProjects().filter((p) => normalizeComparablePath(p) !== normalizeComparablePath(abs));
		writeJsonAtomic(file, [abs, ...current].slice(0, 15));
	});
}
