import { spawnSync, type SpawnSyncOptionsWithStringEncoding, type SpawnSyncReturns } from "node:child_process";

export interface ClipboardOptions {
	platform?: NodeJS.Platform | undefined;
	spawnImpl?: ((cmd: string, args: string[], opts: SpawnSyncOptionsWithStringEncoding) => Pick<SpawnSyncReturns<string>, "status">) | undefined;
}

export function copyTextToClipboard(text: string, options: ClipboardOptions = {}): boolean {
	const platform = options.platform ?? process.platform;
	const run = options.spawnImpl ?? spawnSync;
	const candidates: Array<{ cmd: string; args: string[] }> =
		platform === "win32"
			? [
					{
						cmd: "powershell.exe",
						args: [
							"-NoProfile",
							"-Command",
							"[Console]::InputEncoding = [System.Text.UTF8Encoding]::new($false); Set-Clipboard -Value ([Console]::In.ReadToEnd())",
						],
					},
				]
			: platform === "darwin"
				? [{ cmd: "pbcopy", args: [] }]
				: [
						{ cmd: "wl-copy", args: [] },
						{ cmd: "xclip", args: ["-selection", "clipboard"] },
						{ cmd: "xsel", args: ["--clipboard", "--input"] },
					];

	for (const { cmd, args } of candidates) {
		try {
			const res = run(cmd, args, {
				input: text,
				encoding: "utf8",
				stdio: ["pipe", "ignore", "ignore"],
				windowsHide: true,
			});
			if (res.status === 0) return true;
		} catch {
			// try next backend
		}
	}
	return false;
}
