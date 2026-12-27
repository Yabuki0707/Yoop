import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { ensureDir, getYoopPaths } from "../core/paths.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_YOOP_BIN = path.resolve(__dirname, "..", "..", "bin", "yoop.mjs");

export interface SpawnYoopTerminalParams {
	projectRoot: string;
	sessionFile: string;
	initialPrompt?: string | undefined;
	yoopBin?: string | undefined;
}

export interface SpawnYoopTerminalResult {
	ok: boolean;
	launcher: string;
	fallbackCommand: string;
	error?: string | undefined;
}

function writeTempPromptFile(text: string): string {
	const tmpDir = ensureDir(path.join(getYoopPaths().home, "tmp"));
	const file = path.join(tmpDir, `btw-${Date.now()}-${crypto.randomBytes(4).toString("hex")}.txt`);
	fs.writeFileSync(file, text, "utf8");
	return file;
}

function quoteSh(s: string): string {
	return `'${s.replace(/'/g, "'\\''")}'`;
}

function quotePs(s: string): string {
	return `'${s.replace(/'/g, "''")}'`;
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

export function spawnYoopTerminal(params: SpawnYoopTerminalParams): SpawnYoopTerminalResult {
	const yoopBin = params.yoopBin ?? DEFAULT_YOOP_BIN;
	const promptText = params.initialPrompt?.trim() ?? "";
	const promptFile = promptText ? writeTempPromptFile(promptText) : undefined;
	const nodeExe = process.execPath;
	const args = buildYoopLaunchArgs({
		yoopBin,
		projectRoot: params.projectRoot,
		sessionFile: params.sessionFile,
		promptFile,
	});

	const fallbackCommand = `yoop --project "${path.resolve(params.projectRoot)}" --session "${path.resolve(params.sessionFile)}"`;

	const trySpawn = (cmd: string, cmdArgs: string[], launcher: string): SpawnYoopTerminalResult | null => {
		try {
			const child = spawn(cmd, cmdArgs, {
				detached: true,
				stdio: "ignore",
				cwd: path.resolve(params.projectRoot),
			});
			child.unref();
			return { ok: true, launcher, fallbackCommand };
		} catch {
			return null;
		}
	};

	if (process.platform === "win32") {
		if (hasCommand("wt.exe")) {
			const wtRes = trySpawn(
				"wt.exe",
				["-w", "new", "-d", path.resolve(params.projectRoot), "--", nodeExe, ...args],
				"wt.exe",
			);
			if (wtRes) return wtRes;
		}
		const argList = args.map((a) => quotePs(a)).join(", ");
		const psScript = `Start-Process -FilePath ${quotePs(nodeExe)} -ArgumentList @(${argList}) -WorkingDirectory ${quotePs(path.resolve(params.projectRoot))}`;
		const psRes = trySpawn("powershell.exe", ["-NoProfile", "-Command", psScript], "powershell Start-Process");
		if (psRes) return psRes;
		return { ok: false, launcher: "", fallbackCommand, error: "无法启动新终端窗口" };
	}

	if (process.platform === "darwin") {
		const cmdLine = `${quoteSh(nodeExe)} ${args.map(quoteSh).join(" ")}`;
		const script = `tell application "Terminal" to do script "${cmdLine.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
		const macRes = trySpawn("osascript", ["-e", script], "Terminal.app");
		if (macRes) return macRes;
		return { ok: false, launcher: "", fallbackCommand, error: "无法启动 Terminal.app" };
	}

	const linuxCandidates: Array<{ cmd: string; build: () => string[] }> = [
		{ cmd: "x-terminal-emulator", build: () => ["-e", nodeExe, ...args] },
		{ cmd: "gnome-terminal", build: () => ["--", nodeExe, ...args] },
		{ cmd: "kitty", build: () => [nodeExe, ...args] },
		{ cmd: "alacritty", build: () => ["-e", nodeExe, ...args] },
	];
	for (const candidate of linuxCandidates) {
		if (!hasCommand(candidate.cmd)) continue;
		const res = trySpawn(candidate.cmd, candidate.build(), candidate.cmd);
		if (res) return res;
	}

	return { ok: false, launcher: "", fallbackCommand, error: "未检测到可用的终端启动器" };
}
