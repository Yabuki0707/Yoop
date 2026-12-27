import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { detectSystemLanguage } from "./i18n.js";
import type { GlobalSettings, YoopPaths } from "./types.js";

export const PROJECT_DIR_NAME = ".yoop";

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
		hooksFile: path.join(home, "hooks.json"),
		hookScriptsDir: path.join(home, "hook-scripts"),
	};
}

export function getSharedAgentsSkillsDir(): string {
	return process.env.YOOP_SHARED_SKILLS_DIR
		? path.resolve(process.env.YOOP_SHARED_SKILLS_DIR)
		: path.join(os.homedir(), ".agents", "skills");
}

export function getPiFallbackAgentDir(): string {
	return process.env.PI_CODING_AGENT_DIR
		? path.resolve(process.env.PI_CODING_AGENT_DIR)
		: path.join(os.homedir(), ".pi", "agent");
}

export function resolveUserSpecialDir(kind: "desktop" | "documents"): string {
	if (process.platform === "win32") {
		const winName = kind === "desktop" ? "Desktop" : "MyDocuments";
		try {
			const out = execFileSync(
				"powershell.exe",
				["-NoProfile", "-Command", `[Environment]::GetFolderPath('${winName}')`],
				{ encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
			).trim();
			if (out && fs.existsSync(out)) return out;
		} catch {
			// fallback below
		}
	}
	return path.join(os.homedir(), kind === "desktop" ? "Desktop" : "Documents");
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

export function writeJsonAtomic(filePath: string, data: unknown): void {
	ensureDir(path.dirname(filePath));
	const tmp = `${filePath}.${process.pid}.tmp`;
	fs.writeFileSync(tmp, `${JSON.stringify(data, null, 2)}\n`, "utf8");
	fs.renameSync(tmp, filePath);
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
	const saved = readJsonSafe<Partial<GlobalSettings>>(paths.settingsFile, {});
	return { ...defaults, ...saved };
}

export function saveGlobalSettings(next: GlobalSettings): void {
	writeJsonAtomic(getYoopPaths().settingsFile, next);
}

export function loadRecentProjects(): string[] {
	const list = readJsonSafe<unknown>(getYoopPaths().recentFile, []);
	if (!Array.isArray(list)) return [];
	return list.filter((p): p is string => typeof p === "string" && fs.existsSync(path.join(p, PROJECT_DIR_NAME)));
}

export function recordRecentProject(projectRoot: string): void {
	const paths = getYoopPaths();
	const abs = path.resolve(projectRoot);
	const current = loadRecentProjects().filter((p) => path.resolve(p).toLowerCase() !== abs.toLowerCase());
	writeJsonAtomic(paths.recentFile, [abs, ...current].slice(0, 15));
}
