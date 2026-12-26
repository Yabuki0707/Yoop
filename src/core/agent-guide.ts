import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getYoopHome } from "./paths.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export interface DocIndexEntry {
	fileName: string;
	filePath: string;
	purpose: string;
}

export function getYoopPackageRoot(): string {
	return path.resolve(__dirname, "..", "..");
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
	yoopHome?: string | undefined;
}

export function buildExternalAgentPrompt(options: BuildExternalAgentPromptOptions = {}): string {
	const packageRoot = path.resolve(options.packageRoot ?? getYoopPackageRoot());
	const yoopHome = options.yoopHome ?? getYoopHome();
	const docs = getDocIndexEntries(packageRoot);
	const agentsMdPath = path.join(packageRoot, "AGENTS.md");
	const docLines = docs.map((d) => `- ${d.filePath} — ${d.purpose}`);
	if (fs.existsSync(agentsMdPath)) {
		docLines.push(`- ${agentsMdPath} — 仓库开发硬约束与验收门禁`);
	}

	return [
		"你需要帮我了解、调用、配置或修改 Yoop（YarnLoop）。在动手前，请先按需读取以下本地文档：",
		"",
		`Yoop 包/仓库根目录：${packageRoot}`,
		`Yoop 全局运行目录：${yoopHome}（可通过环境变量 YOOP_HOME 覆盖）`,
		"项目元数据目录：<写作项目>/.yoop/（config.json、theme.md、可选 skills/）",
		"",
		"## 文档索引",
		...docLines,
		"",
		"## 关键边界（务必遵守）",
		"- 调用方式：yoop 或 yoop --project <dir>；当前为交互式全屏 TUI，无 --print / -p 非交互模式，请勿在无 TTY 管道里运行期待文本输出。",
		"- 快捷键：Ctrl+Q（或空输入框 Ctrl+D / /quit）退出，Esc 中断/取消；禁止重新绑定任何 Ctrl+C 快捷键。",
		"- 数据隔离：严禁修改 ~/.pi/agent/（仅只读回退）；Yoop 只写 ~/.yoop/ 与 <项目>/.yoop/。",
		"- 配置优先：自定义提示词、模块、禁词、Skills、厂商优先修改热加载文件（见 docs/customization.md）。",
		"- 源码改动：先读 AGENTS.md 与 docs/architecture.md，遵循 TDD，完成后必须在仓库根目录运行 npm run verify 且退出码为 0。",
	].join("\n");
}
