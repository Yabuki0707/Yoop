import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
	parsePermissionTierArg,
	parseThinkingLevelArg,
	runHeadlessPrompt,
} from "./agent/headless.js";
import { YoopApp } from "./ui/app.js";
import { buildYoopLogo } from "./ui/theme.js";

const args = process.argv.slice(2);

if (args.includes("--help") || args.includes("-h")) {
	const colorized = Boolean(process.stdout.isTTY && !process.env.NO_COLOR);
	console.log(buildYoopLogo("开启你的Yarn Loop", colorized).join("\n"));
	console.log(`
  yoop                                    启动交互终端并选择项目
  yoop --project <dir>                    指定项目目录
  yoop --session <file>                   打开指定会话文件
  yoop --project <dir> -p "<任务>"        非交互/管道模式（支持 stdin 管道输入）
    --mode readonly|ask|auto              非交互权限档位（ask 档不弹窗，自动拒写）
    --model <provider/id>                 临时指定模型
    --thinking off|low|medium|high|xhigh  临时指定思考强度
    --json                                以 JSON 输出结果
  yoop -v, --version                      版本
  yoop -h, --help                         帮助
`);
	process.exit(0);
}

function readPackageVersion(): string {
	try {
		const pkgPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../package.json");
		const parsed = JSON.parse(fs.readFileSync(pkgPath, "utf8")) as { version?: unknown };
		return typeof parsed.version === "string" && parsed.version.trim()
			? parsed.version.trim()
			: "0.0.0";
	} catch {
		return "0.0.0";
	}
}

if (args.includes("--version") || args.includes("-v")) {
	console.log(`yoop ${readPackageVersion()} (YarnLoop)`);
	process.exit(0);
}

function getArgValue(flag: string, shortFlag?: string): string | null {
	const idx = args.indexOf(flag);
	const found = idx !== -1 ? idx : shortFlag ? args.indexOf(shortFlag) : -1;
	if (found === -1) return null;
	const next = args[found + 1];
	if (!next || next.startsWith("-")) return null;
	return next;
}

function hasFlag(flag: string, shortFlag?: string): boolean {
	return args.includes(flag) || Boolean(shortFlag && args.includes(shortFlag));
}

async function readStdinAll(): Promise<string> {
	if (process.stdin.isTTY) return "";
	const chunks: Buffer[] = [];
	for await (const chunk of process.stdin) {
		chunks.push(typeof chunk === "string" ? Buffer.from(chunk, "utf8") : (chunk as Buffer));
	}
	return Buffer.concat(chunks).toString("utf8").trim();
}

const project = getArgValue("--project");
const sessionFile = getArgValue("--session");
const promptFile = getArgValue("--prompt-file");
const headlessFlag = hasFlag("--print", "-p");

if (headlessFlag) {
	const inlinePrompt = getArgValue("--print", "-p") ?? "";
	const pipedPrompt = await readStdinAll();
	const prompt = [inlinePrompt, pipedPrompt].filter(Boolean).join("\n\n").trim();
	if (!project) {
		console.error("非交互模式必须通过 --project <dir> 指定项目目录。");
		process.exit(1);
	}
	if (!prompt) {
		console.error("非交互模式缺少任务文本：请传入 -p \"任务\" 或通过 stdin 管道输入。");
		process.exit(1);
	}
	const jsonOutput = hasFlag("--json");
	const res = await runHeadlessPrompt({
		projectRoot: project,
		prompt,
		sessionFile,
		permissionTier: parsePermissionTierArg(getArgValue("--mode")),
		modelSpec: getArgValue("--model"),
		thinkingLevel: parseThinkingLevelArg(getArgValue("--thinking")),
		jsonOutput,
	});
	if (jsonOutput) {
		console.log(JSON.stringify(res, null, 2));
	} else if (res.ok) {
		process.stdout.write(res.text.endsWith("\n") ? res.text : `${res.text}\n`);
	} else {
		console.error(res.error || "执行失败");
	}
	process.exit(res.ok ? 0 : 1);
}

let initialPrompt: string | null = null;
if (promptFile && fs.existsSync(promptFile)) {
	try {
		initialPrompt = fs.readFileSync(promptFile, "utf8").trim() || null;
		fs.unlinkSync(promptFile);
	} catch {
		// ignore cleanup failure
	}
}

const app = new YoopApp({ project, sessionFile, initialPrompt });
await app.init();
