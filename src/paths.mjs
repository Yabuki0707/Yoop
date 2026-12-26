import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

export const PROJECT_DIR_NAME = ".yoop";

export function getYoopHome() {
	return process.env.YOOP_HOME ? path.resolve(process.env.YOOP_HOME) : path.join(os.homedir(), ".yoop");
}

export function getYoopPaths() {
	const home = getYoopHome();
	return {
		home,
		agentDir: path.join(home, "agent"),
		promptsDir: path.join(home, "prompts"),
		mainPromptsDir: path.join(home, "prompts", "main"),
		modulesDir: path.join(home, "prompts", "modules"),
		tasteFile: path.join(home, "prompts", "taste.md"),
		settingsFile: path.join(home, "settings.json"),
		recentFile: path.join(home, "recent.json"),
		sessionsDir: path.join(home, "sessions"),
	};
}

export function getPiFallbackAgentDir() {
	return process.env.PI_CODING_AGENT_DIR
		? path.resolve(process.env.PI_CODING_AGENT_DIR)
		: path.join(os.homedir(), ".pi", "agent");
}

export function resolveUserSpecialDir(kind) {
	// kind: "desktop" | "documents"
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
	const fallback = path.join(os.homedir(), kind === "desktop" ? "Desktop" : "Documents");
	return fallback;
}

export function ensureDir(dir) {
	fs.mkdirSync(dir, { recursive: true });
	return dir;
}

export function readJsonSafe(filePath, fallback) {
	try {
		if (!fs.existsSync(filePath)) return fallback;
		return JSON.parse(fs.readFileSync(filePath, "utf8"));
	} catch {
		return fallback;
	}
}

export function writeJsonAtomic(filePath, data) {
	ensureDir(path.dirname(filePath));
	const tmp = `${filePath}.${process.pid}.tmp`;
	fs.writeFileSync(tmp, `${JSON.stringify(data, null, 2)}\n`, "utf8");
	fs.renameSync(tmp, filePath);
}

export function loadGlobalSettings() {
	const paths = getYoopPaths();
	const defaults = {
		uiLanguage: "zh-CN",
		defaultCotLanguage: "zh-CN",
		defaultMainPrompt: "anti-fish-bagu",
		defaultModules: [],
		defaultPermission: "ask",
		autoAllowBash: false,
		defaultProvider: undefined,
		defaultModel: undefined,
		defaultThinkingLevel: "medium",
		externalEditor: process.env.EDITOR || (process.platform === "win32" ? "notepad" : "vi"),
	};
	const saved = readJsonSafe(paths.settingsFile, {});
	return { ...defaults, ...saved };
}

export function saveGlobalSettings(next) {
	const paths = getYoopPaths();
	writeJsonAtomic(paths.settingsFile, next);
}

export function loadRecentProjects() {
	const paths = getYoopPaths();
	const list = readJsonSafe(paths.recentFile, []);
	if (!Array.isArray(list)) return [];
	return list.filter((p) => typeof p === "string" && fs.existsSync(path.join(p, PROJECT_DIR_NAME)));
}

export function recordRecentProject(projectRoot) {
	const paths = getYoopPaths();
	const abs = path.resolve(projectRoot);
	const current = loadRecentProjects().filter((p) => path.resolve(p).toLowerCase() !== abs.toLowerCase());
	const next = [abs, ...current].slice(0, 15);
	writeJsonAtomic(paths.recentFile, next);
}
