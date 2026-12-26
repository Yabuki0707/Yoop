import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function getYoopPackageRoot(): string {
	return path.resolve(__dirname, "..", "..");
}

export function getExternalYoopSkillDir(packageRoot: string = getYoopPackageRoot()): string {
	return path.join(path.resolve(packageRoot), "external-skill", "yoop");
}

export interface BuildExternalAgentPromptOptions {
	packageRoot?: string | undefined;
}

export function buildExternalAgentPrompt(options: BuildExternalAgentPromptOptions = {}): string {
	const packageRoot = path.resolve(options.packageRoot ?? getYoopPackageRoot());
	const skillDir = getExternalYoopSkillDir(packageRoot);

	return [
		"安装并使用 Yoop 外部 Skill：",
		"",
		`源目录：${skillDir}`,
		"",
		"1. 将 `yoop` 目录复制到你的 skills 目录（如 `~/.agents/skills/yoop` 或 `~/.claude/skills/yoop`）。",
		"2. 调用 Yoop 或委派写作任务前，先读取其中的 `SKILL.md`。",
	].join("\n");
}
