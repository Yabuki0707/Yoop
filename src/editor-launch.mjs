import { spawnSync } from "node:child_process";

/**
 * Pause the TUI cleanly, open an external editor on filePath, wait until closed, then resume.
 */
export function openExternalEditorSync(filePath, editorCmd, terminal) {
	const cmd = (editorCmd || (process.platform === "win32" ? "notepad" : "vi")).trim();
	try {
		if (terminal && typeof terminal.stop === "function") {
			terminal.stop();
		}
		if (process.platform === "win32" && cmd.toLowerCase() === "notepad") {
			spawnSync("notepad.exe", [filePath], { stdio: "inherit" });
		} else {
			// Split simple command + flags if present
			const parts = cmd.match(/(?:[^\s"]+|"[^"]*")+/g) || [cmd];
			const bin = parts[0].replace(/^"|"$/g, "");
			const args = [...parts.slice(1).map((p) => p.replace(/^"|"$/g, "")), filePath];
			spawnSync(bin, args, {
				stdio: "inherit",
				shell: process.platform === "win32",
			});
		}
		return { ok: true };
	} catch (err) {
		return { ok: false, error: err?.message || String(err) };
	}
}
