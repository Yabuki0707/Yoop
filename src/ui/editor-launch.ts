import { spawnSync } from "node:child_process";
import type { PiTerminal } from "../agent/pi-bridge.js";

export interface ExternalEditorResult {
	ok: boolean;
	error?: string | undefined;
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
		if (process.platform === "win32" && cmd.toLowerCase() === "notepad") {
			spawnSync("notepad.exe", [filePath], { stdio: "inherit" });
		} else {
			const parts = cmd.match(/(?:[^\s"]+|"[^"]*")+/g) ?? [cmd];
			const bin = (parts[0] ?? cmd).replace(/^"|"$/g, "");
			const args = [...parts.slice(1).map((p) => p.replace(/^"|"$/g, "")), filePath];
			spawnSync(bin, args, {
				stdio: "inherit",
				shell: process.platform === "win32",
			});
		}
		return { ok: true };
	} catch (err) {
		return { ok: false, error: err instanceof Error ? err.message : String(err) };
	}
}
