import fs from "node:fs";
import path from "node:path";
import { withFileLock } from "./file-lock.js";
import { PROJECT_DIR_NAME, ensureDir, readJsonSafe, writeJsonAtomic, recordRecentProject } from "./paths.js";
import type { LoadedProject, ModuleOptions, ProjectConfig } from "./types.js";

export { isPathInside } from "./path-safety.js";

export const DEFAULT_THEME_TEMPLATE = `# 主题提示词

## 受众与发布定位
- 作品属性（个人自娱 / 具体平台公开作品，如起点、番茄、晋江、知乎盐选等）：
- 目标读者阅读体感与核心卖点：

## 题材与基调
- 题材类型：
- 情绪与氛围底色：

## 核心矛盾
- 这一作品到底在写什么冲突：

## 本作特有规矩
- 世界观/时代语域/称谓红线：
- 叙述视角默认值：

## 参考样段（1～3 段，学节奏与口气，不抄内容）
- （可粘贴本作定调片段或同取向好样段）
`;

export interface InitProjectOptions {
	name?: string | undefined;
	mainPrompt?: string | null | undefined;
	modules?: string[] | null | undefined;
	themeContent?: string | undefined;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
	return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function parseProjectConfig(raw: unknown, defaultName: string): ProjectConfig {
	if (!isPlainObject(raw)) return { name: defaultName, mainPrompt: null, modules: null };
	const name = typeof raw.name === "string" && raw.name.trim() ? raw.name : defaultName;
	const mainPrompt = typeof raw.mainPrompt === "string" ? raw.mainPrompt : null;
	const modules =
		Array.isArray(raw.modules) && raw.modules.every((m): m is string => typeof m === "string") ? [...raw.modules] : null;
	const config: ProjectConfig = { name, mainPrompt, modules };
	if (typeof raw.createdAt === "string") config.createdAt = raw.createdAt;
	if (isPlainObject(raw.moduleOptions)) {
		const moduleOptions: ModuleOptions = {};
		for (const [key, value] of Object.entries(raw.moduleOptions)) {
			if (isPlainObject(value)) moduleOptions[key] = value;
		}
		config.moduleOptions = moduleOptions;
	}
	return config;
}

export function getProjectConfigDir(projectRoot: string): string {
	return path.join(path.resolve(projectRoot), PROJECT_DIR_NAME);
}

export function getProjectConfigFile(projectRoot: string): string {
	return path.join(getProjectConfigDir(projectRoot), "config.json");
}

export function getProjectThemeFile(projectRoot: string): string {
	return path.join(getProjectConfigDir(projectRoot), "theme.md");
}

export function isYoopProject(dir: string | null | undefined): boolean {
	if (!dir) return false;
	return fs.existsSync(getProjectConfigDir(dir));
}

export function initYoopProject(
	projectRoot: string,
	options: InitProjectOptions = {},
): Omit<LoadedProject, "theme"> {
	const abs = path.resolve(projectRoot);
	const metaDir = getProjectConfigDir(abs);
	ensureDir(abs);
	ensureDir(metaDir);

	const configFile = getProjectConfigFile(abs);
	const config = withFileLock(configFile, () => {
		const existingRaw = readJsonSafe<unknown>(configFile, null);
		const next: ProjectConfig = isPlainObject(existingRaw)
			? parseProjectConfig(existingRaw, path.basename(abs))
			: {
					name: options.name || path.basename(abs),
					createdAt: new Date().toISOString(),
					mainPrompt: options.mainPrompt ?? null,
					modules: Array.isArray(options.modules) ? options.modules : null,
				};
		writeJsonAtomic(configFile, next);
		return next;
	});

	const themeFile = getProjectThemeFile(abs);
	if (!fs.existsSync(themeFile)) {
		fs.writeFileSync(themeFile, options.themeContent ?? DEFAULT_THEME_TEMPLATE, "utf8");
	}

	recordRecentProject(abs);
	return { root: abs, metaDir, configFile, themeFile, config };
}

export function loadProject(projectRoot: string): LoadedProject | null {
	const abs = path.resolve(projectRoot);
	if (!isYoopProject(abs)) return null;
	const metaDir = getProjectConfigDir(abs);
	const configFile = getProjectConfigFile(abs);
	const themeFile = getProjectThemeFile(abs);
	const rawConfig = readJsonSafe<unknown>(configFile, null);
	const config = parseProjectConfig(rawConfig, path.basename(abs));
	const theme = fs.existsSync(themeFile) ? fs.readFileSync(themeFile, "utf8") : "";
	recordRecentProject(abs);
	return { root: abs, metaDir, configFile, themeFile, config, theme };
}

export function patchProjectConfig(projectRoot: string, patch: Partial<ProjectConfig>): ProjectConfig {
	const abs = path.resolve(projectRoot);
	const configFile = getProjectConfigFile(abs);
	return withFileLock(configFile, () => {
		const current = parseProjectConfig(readJsonSafe<unknown>(configFile, null), path.basename(abs));
		const raw: Record<string, unknown> = { ...current };
		for (const [key, value] of Object.entries(patch)) {
			if (value !== undefined) raw[key] = value;
		}
		const next = parseProjectConfig(raw, path.basename(abs));
		writeJsonAtomic(configFile, next);
		return next;
	});
}

export function saveProjectTheme(projectRoot: string, content: string): void {
	const themeFile = getProjectThemeFile(projectRoot);
	ensureDir(path.dirname(themeFile));
	fs.writeFileSync(themeFile, content, "utf8");
}
