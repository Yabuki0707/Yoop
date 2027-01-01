import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseCliArgs, type CliArgs } from "./cli-args.js";
import type { PermissionTier, ThinkingLevel } from "./core/types.js";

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

async function readStdinAll(): Promise<string> {
	if (process.stdin.isTTY) return "";
	const chunks: Buffer[] = [];
	for await (const chunk of process.stdin) {
		chunks.push(typeof chunk === "string" ? Buffer.from(chunk, "utf8") : (chunk as Buffer));
	}
	return Buffer.concat(chunks).toString("utf8").trim();
}

function printHeadlessError(message: string, jsonOutput: boolean): never {
	if (jsonOutput) {
		console.log(JSON.stringify({ ok: false, sessionId: "", modelId: "", text: "", error: message }, null, 2));
	} else {
		console.error(message);
	}
	process.exit(1);
}

async function runHeadless(args: CliArgs): Promise<void> {
	const { parsePermissionTierArg, parseThinkingLevelArg, runHeadlessPrompt } = await import("./agent/headless.js");
	let permissionTier: PermissionTier | null;
	let thinkingLevel: ThinkingLevel | null;
	try {
		permissionTier = parsePermissionTierArg(args.mode);
		thinkingLevel = parseThinkingLevelArg(args.thinking);
	} catch (err) {
		printHeadlessError(err instanceof Error ? err.message : String(err), args.json);
	}
	if (!args.project) {
		printHeadlessError("非交互模式必须通过 --project <dir> 指定项目目录。", args.json);
	}
	const pipedPrompt = await readStdinAll();
	const prompt = [args.prompt ?? "", pipedPrompt].filter(Boolean).join("\n\n").trim();
	if (!prompt) {
		printHeadlessError("非交互模式缺少任务文本：请传入 -p \"任务\" 或通过 stdin 管道输入。", args.json);
	}
	const res = await runHeadlessPrompt({
		projectRoot: args.project,
		prompt,
		sessionFile: args.sessionFile,
		permissionTier,
		modelSpec: args.model,
		thinkingLevel,
		jsonOutput: args.json,
	}).catch((err: unknown) => printHeadlessError(err instanceof Error ? err.message : String(err), args.json));
	if (args.json) {
		console.log(JSON.stringify(res, null, 2));
	} else {
		for (const warning of res.warnings ?? []) console.error(`[警告] ${warning}`);
		if (res.ok) process.stdout.write(res.text.endsWith("\n") ? res.text : `${res.text}\n`);
		else console.error(res.error || "执行失败");
	}
	process.exit(res.ok ? 0 : 1);
}

let args: CliArgs;
try {
	args = parseCliArgs(process.argv.slice(2));
} catch (err) {
	console.error(err instanceof Error ? err.message : String(err));
	process.exit(1);
}

if (args.help) {
	const { buildYoopLogo } = await import("./ui/theme.js");
	const colorized = Boolean(process.stdout.isTTY && !process.env.NO_COLOR);
	console.log(buildYoopLogo("开启你的Yarn Loop", colorized).join("\n"));
	console.log(`
  yoop                                    启动交互终端并选择项目
  yoop --project <dir>                    指定项目目录
  yoop --session <file>                   打开指定会话文件
  yoop --project <dir> -p "<任务>"        非交互/管道模式（支持 stdin 管道输入）
    --mode readonly|ask|auto              非交互权限档位（ask 档不弹窗，自动拒写）
    --model <provider/id>                 临时指定模型
    --thinking off|minimal|low|medium|high|xhigh  临时指定思考强度
    --json                                以 JSON 输出结果
    --flag=值 或 -p -- "- 任务"           以 '-' 开头的取值写法
  yoop -v, --version                      版本
  yoop -h, --help                         帮助
`);
	process.exit(0);
}

if (args.version) {
	console.log(`yoop ${readPackageVersion()} (YarnLoop)`);
	process.exit(0);
}

if (args.printMode) {
	await runHeadless(args);
} else {
	let initialPrompt: string | null = null;
	if (args.promptFile) {
		try {
			const { consumeOwnedPromptFile } = await import("./core/tmp-files.js");
			initialPrompt = consumeOwnedPromptFile(args.promptFile);
		} catch (err) {
			console.error(err instanceof Error ? err.message : String(err));
			process.exit(1);
		}
	}
	const { YoopApp } = await import("./ui/app.js");
	const app = new YoopApp({ project: args.project, sessionFile: args.sessionFile, initialPrompt });
	await app.init();
}
