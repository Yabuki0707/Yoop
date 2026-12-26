import fs from "node:fs";
import path from "node:path";
import { PROJECT_DIR_NAME, ensureDir, readJsonSafe, writeJsonAtomic, recordRecentProject } from "./paths.js";
import type { LoadedProject, PermissionTier, ProjectConfig } from "./types.js";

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
	permission?: PermissionTier | undefined;
	mainPrompt?: string | null | undefined;
	modules?: string[] | null | undefined;
	themeContent?: string | undefined;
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

export function findYoopProjectUpward(startDir: string): string | null {
	let cur = path.resolve(startDir);
	while (true) {
		if (isYoopProject(cur)) return cur;
		const parent = path.dirname(cur);
		if (parent === cur) return null;
		cur = parent;
	}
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
	const existing = readJsonSafe<ProjectConfig | null>(configFile, null);
	const config: ProjectConfig = existing ?? {
		name: options.name || path.basename(abs),
		createdAt: new Date().toISOString(),
		permission: options.permission || "ask",
		mainPrompt: options.mainPrompt ?? null,
		modules: Array.isArray(options.modules) ? options.modules : null,
	};
	writeJsonAtomic(configFile, config);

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
	const config = readJsonSafe<ProjectConfig>(configFile, {
		name: path.basename(abs),
		permission: "ask",
		mainPrompt: null,
		modules: null,
	});
	const theme = fs.existsSync(themeFile) ? fs.readFileSync(themeFile, "utf8") : "";
	recordRecentProject(abs);
	return { root: abs, metaDir, configFile, themeFile, config, theme };
}

export function saveProjectConfig(projectRoot: string, config: ProjectConfig): void {
	writeJsonAtomic(getProjectConfigFile(projectRoot), config);
}

export function saveProjectTheme(projectRoot: string, content: string): void {
	const themeFile = getProjectThemeFile(projectRoot);
	ensureDir(path.dirname(themeFile));
	fs.writeFileSync(themeFile, content, "utf8");
}

export function isPathInside(targetPath: string, rootDir: string): boolean {
	const absTarget = path.resolve(targetPath);
	const absRoot = path.resolve(rootDir);
	const rel = path.relative(absRoot, absTarget);
	return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}
