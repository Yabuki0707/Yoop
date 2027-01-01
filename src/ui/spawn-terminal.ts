import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import type { TranslateFn } from "../core/i18n.js";
import { writeTempPromptFile } from "../core/tmp-files.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_YOOP_BIN = path.resolve(__dirname, "..", "..", "bin", "yoop.mjs");

export interface SpawnYoopTerminalParams {
	projectRoot: string;
	sessionFile: string;
	initialPrompt?: string | undefined;
	yoopBin?: string | undefined;
	t: TranslateFn;
}

export interface SpawnYoopTerminalResult {
	ok: boolean;
	launcher: string;
	fallbackCommand: string;
	error?: string | undefined;
}

export interface SpawnDetachedResult {
	ok: boolean;
	error?: string | undefined;
}

function quoteSh(s: string): string {
	return `'${s.replace(/'/g, "'\\''")}'`;
}

function quotePs(s: string): string {
	return `'${s.replace(/'/g, "''")}'`;
}

function quoteWinArg(arg: string): string {
	if (arg.length > 0 && !/[\s"]/.test(arg)) return arg;
	return `"${arg.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, "$1$1")}"`;
}

export function buildYoopLaunchArgs(params: {
	yoopBin: string;
	projectRoot: string;
	sessionFile: string;
	promptFile?: string | undefined;
}): string[] {
	const args = [
		path.resolve(params.yoopBin),
		"--project",
		path.resolve(params.projectRoot),
		"--session",
		path.resolve(params.sessionFile),
	];
	if (params.promptFile) {
		args.push("--prompt-file", path.resolve(params.promptFile));
	}
	return args;
}

function hasCommand(cmd: string): boolean {
	try {
		const check = process.platform === "win32" ? "where.exe" : "which";
		const res = spawnSync(check, [cmd], { stdio: "ignore" });
		return res.status === 0;
	} catch {
		return false;
	}
}

export function buildWindowsPowerShellScript(nodeExe: string, args: string[], cwd: string): string {
	const argLine = args.map(quoteWinArg).join(" ");
	const argPart = argLine ? ` -ArgumentList ${quotePs(argLine)}` : "";
	return `Start-Process -FilePath ${quotePs(nodeExe)}${argPart} -WorkingDirectory ${quotePs(cwd)} -PassThru -ErrorAction Stop | Out-Null`;
}

export function buildFallbackCommand(
	params: { projectRoot: string; sessionFile: string },
	promptFile?: string,
): string {
	const base = `yoop --project "${path.resolve(params.projectRoot)}" --session "${path.resolve(params.sessionFile)}"`;
	return promptFile ? `${base} --prompt-file "${path.resolve(promptFile)}"` : base;
}

export function spawnDetached(cmd: string, cmdArgs: string[], cwd: string): Promise<SpawnDetachedResult> {
	return new Promise((resolve) => {
		let child: ReturnType<typeof spawn>;
		try {
			child = spawn(cmd, cmdArgs, { detached: true, stdio: "ignore", cwd });
		} catch (err) {
			resolve({ ok: false, error: err instanceof Error ? err.message : String(err) });
			return;
		}
		let settled = false;
		const finish = (result: SpawnDetachedResult): void => {
			if (settled) return;
			settled = true;
			resolve(result);
		};
		child.once("error", (err) => finish({ ok: false, error: err.message }));
		child.once("spawn", () => {
			child.unref();
			finish({ ok: true });
		});
	});
}

export async function spawnYoopTerminal(params: SpawnYoopTerminalParams): Promise<SpawnYoopTerminalResult> {
	const yoopBin = params.yoopBin ?? DEFAULT_YOOP_BIN;
	const promptText = params.initialPrompt?.trim() ?? "";
	const promptFile = promptText ? writeTempPromptFile(promptText) : undefined;
	const nodeExe = process.execPath;
	const cwd = path.resolve(params.projectRoot);
	const args = buildYoopLaunchArgs({
		yoopBin,
		projectRoot: params.projectRoot,
		sessionFile: params.sessionFile,
		promptFile,
	});
	const fallbackCommand = buildFallbackCommand(params, promptFile);

	const trySpawn = async (
		cmd: string,
		cmdArgs: string[],
		launcher: string,
	): Promise<SpawnYoopTerminalResult | null> => {
		const res = await spawnDetached(cmd, cmdArgs, cwd);
		return res.ok ? { ok: true, launcher, fallbackCommand } : null;
	};

	if (process.platform === "win32") {
		if (hasCommand("wt.exe")) {
			const wtRes = await trySpawn(
				"wt.exe",
				["-w", "new", "-d", cwd, "--", nodeExe, ...args],
				"wt.exe",
			);
			if (wtRes) return wtRes;
		}
		const psRes = spawnSync(
			"powershell.exe",
			["-NoProfile", "-Command", buildWindowsPowerShellScript(nodeExe, args, cwd)],
			{ cwd, stdio: "ignore" },
		);
		if (!psRes.error && psRes.status === 0) {
			return { ok: true, launcher: "powershell Start-Process", fallbackCommand };
		}
		return { ok: false, launcher: "", fallbackCommand, error: params.t("terminalNoWindow") };
	}

	if (process.platform === "darwin") {
		const cmdLine = `${quoteSh(nodeExe)} ${args.map(quoteSh).join(" ")}`;
		const script = `tell application "Terminal" to do script "${cmdLine.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
		const macRes = await trySpawn("osascript", ["-e", script], "Terminal.app");
		if (macRes) return macRes;
		return { ok: false, launcher: "", fallbackCommand, error: params.t("terminalNoTerminalApp") };
	}

	const linuxCandidates: Array<{ cmd: string; build: () => string[] }> = [
		{ cmd: "x-terminal-emulator", build: () => ["-e", nodeExe, ...args] },
		{ cmd: "gnome-terminal", build: () => ["--", nodeExe, ...args] },
		{ cmd: "kitty", build: () => [nodeExe, ...args] },
		{ cmd: "alacritty", build: () => ["-e", nodeExe, ...args] },
	];
	for (const candidate of linuxCandidates) {
		if (!hasCommand(candidate.cmd)) continue;
		const res = await trySpawn(candidate.cmd, candidate.build(), candidate.cmd);
		if (res) return res;
	}

	return { ok: false, launcher: "", fallbackCommand, error: params.t("terminalNoLauncher") };
}
