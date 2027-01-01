import fs from "node:fs";
import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import type { PiTerminal } from "../agent/pi-bridge.js";

export interface ExternalEditorResult {
	ok: boolean;
	error?: string | undefined;
	errorCode?: "signal" | "exit" | undefined;
	signal?: string | undefined;
	status?: number | null | undefined;
}

interface SpawnOutcome {
	error?: Error | undefined;
	status: number | null;
	signal: NodeJS.Signals | null;
}

function parseEditorCommand(cmd: string): { bin: string; args: string[] } {
	const parts = cmd.match(/(?:[^\s"]+|"[^"]*")+/g) ?? [cmd];
	const bin = (parts[0] ?? cmd).replace(/^"|"$/g, "");
	const args = parts.slice(1).map((p) => p.replace(/^"|"$/g, ""));
	return { bin, args };
}

function resolveWindowsExecutable(bin: string): string {
	if (/\.(cmd|bat)$/i.test(bin) && fs.existsSync(bin)) return bin;
	const res = spawnSync("where.exe", [bin], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
	const first = (res.stdout ?? "")
		.split(/\r?\n/)
		.map((line) => line.trim())
		.find(Boolean);
	return res.status === 0 && first ? first : bin;
}

function runWindowsCmdShim(shimPath: string, args: string[]): SpawnSyncReturns<Buffer> {
	const env: NodeJS.ProcessEnv = { ...process.env, YOOP_EDITOR_BIN: shimPath };
	const refs = ['"%YOOP_EDITOR_BIN%"'];
	args.forEach((arg, index) => {
		const key = `YOOP_EDITOR_ARG_${index}`;
		env[key] = arg;
		refs.push(`"%${key}%"`);
	});
	return spawnSync(process.env.ComSpec ?? "cmd.exe", ["/d", "/s", "/c", `"${refs.join(" ")}"`], {
		stdio: "inherit",
		env,
		windowsVerbatimArguments: true,
	});
}

function outcomeToResult(res: SpawnOutcome): ExternalEditorResult {
	if (res.error) return { ok: false, error: res.error.message };
	if (res.status !== 0) {
		if (res.signal) {
			return { ok: false, errorCode: "signal", signal: res.signal, error: `signal ${res.signal}` };
		}
		return { ok: false, errorCode: "exit", status: res.status, error: `exit ${res.status ?? "unknown"}` };
	}
	return { ok: true };
}

export function openExternalEditorSync(
	filePath: string,
	editorCmd: string | undefined,
	terminal: PiTerminal | null | undefined,
): ExternalEditorResult {
	const cmd = (editorCmd || (process.platform === "win32" ? "notepad" : "vi")).trim();
	try {
		if (terminal && typeof terminal.stop === "function") {
			terminal.stop();
		}
		const { bin, args } = parseEditorCommand(cmd);
		const fullArgs = [...args, filePath];
		if (process.platform === "win32") {
			const resolved = resolveWindowsExecutable(bin);
			if (/\.(cmd|bat)$/i.test(resolved)) {
				return outcomeToResult(runWindowsCmdShim(resolved, fullArgs));
			}
			return outcomeToResult(spawnSync(resolved, fullArgs, { stdio: "inherit" }));
		}
		return outcomeToResult(spawnSync(bin, fullArgs, { stdio: "inherit" }));
	} catch (err) {
		return { ok: false, error: err instanceof Error ? err.message : String(err) };
	}
}
