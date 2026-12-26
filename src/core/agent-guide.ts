import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export interface DocIndexEntry {
	fileName: string;
	filePath: string;
	purpose: string;
}

export function getYoopPackageRoot(): string {
	return path.resolve(__dirname, "..", "..");
}

export function getExternalYoopSkillDir(packageRoot: string = getYoopPackageRoot()): string {
	return path.join(path.resolve(packageRoot), "external-skill", "yoop");
}

export function getDocIndexEntries(packageRoot: string = getYoopPackageRoot()): DocIndexEntry[] {
	const root = path.resolve(packageRoot);
	const docsDir = path.join(root, "docs");
	return [
		{
			fileName: "docs/README.md",
			filePath: path.join(docsDir, "README.md"),
			purpose: "总索引与目录速查",
		},
		{
			fileName: "docs/usage.md",
			filePath: path.join(docsDir, "usage.md"),
			purpose: "CLI 启动、斜杠命令、快捷键与调用边界",
		},
		{
			fileName: "docs/customization.md",
			filePath: path.join(docsDir, "customization.md"),
			purpose: "热加载配置、提示词/模块/禁词/Skills/18 家厂商 Schema",
		},
		{
			fileName: "docs/architecture.md",
			filePath: path.join(docsDir, "architecture.md"),
			purpose: "分层架构、硬性校验规则与产品红线",
		},
	];
}

export interface BuildExternalAgentPromptOptions {
	packageRoot?: string | undefined;
}

export function buildExternalAgentPrompt(options: BuildExternalAgentPromptOptions = {}): string {
	const packageRoot = path.resolve(options.packageRoot ?? getYoopPackageRoot());
	const skillDir = getExternalYoopSkillDir(packageRoot);
	const skillMd = path.join(skillDir, "SKILL.md");
	const overviewMd = path.join(skillDir, "references", "overview.md");
	const docsReadme = path.join(packageRoot, "docs", "README.md");

	const lines = [
		"请为自己安装并使用 Yoop（YarnLoop）外部调用 Skill，以便后续直接调用 Yoop 或将写作任务委派给它。",
		"",
		`Skill 源目录：${skillDir}`,
		`- 主文件：${skillMd}`,
		`- 浅层概览（按需阅读）：${overviewMd}`,
		"",
		"## 安装步骤",
		"1. 将整个 `yoop` 文件夹完整复制（或软链接）到**你自己（外部 Agent）**的 skills 目录中，例如：",
		"   - 通用共享：`~/.agents/skills/yoop`",
		"   - Claude Code：`~/.claude/skills/yoop`（或项目内 `.claude/skills/yoop`）",
		"   - 若你使用其他宿主，放到该宿主对应的 skills 目录。",
		"2. 保持 `SKILL.md` 与 `references/overview.md` 的相对结构不变。",
		"3. **不要**复制到 `~/.yoop/skills/`（那是 Yoop 自己运行时使用的技能目录，不含此技能）。",
		"",
		"## 使用方式",
		"- 安装后重新加载技能（或直接读取 `SKILL.md`），在需要调用 Yoop 或把小说起草/续写/润色任务当子代理委派给 Yoop 时遵循其中步骤。",
		"- 只需要了解 Yoop 怎么工作时再读 `references/overview.md`。",
	];

	if (fs.existsSync(docsReadme)) {
		lines.push(`- 仅当我明确要求深度定制配置或修改 Yoop 源码时，再去读 ${docsReadme}。`);
	}

	return lines.join("\n");
}
