#!/usr/bin/env node
import { spawn } from "node:child_process";

const args = process.argv.slice(2);
const soundOnly = args.includes("--sound-only");
const isTest = args.includes("--test");

let title = "Yoop";
let message = "本轮写作已完成";
for (let i = 0; i < args.length; i++) {
	if (args[i] === "--title" && args[i + 1]) title = args[++i];
	else if (args[i] === "--message" && args[i + 1]) message = args[++i];
}

function escapePsSingle(str) {
	return String(str).replace(/'/g, "''");
}

const dryRun = process.env.YOOP_HOOK_NOTIFY_DRY_RUN === "1";

function spawnBackground(command, args, options = {}) {
	const child = spawn(command, args, { detached: true, stdio: "ignore", ...options });
	child.on("error", () => {});
	child.unref();
}

try {
	if (dryRun) {
		// skip OS side effects in automated tests
	} else if (process.platform === "win32") {
		const ps = soundOnly
			? "[System.Media.SystemSounds]::Asterisk.Play()"
			: [
					"[System.Media.SystemSounds]::Asterisk.Play();",
					"Add-Type -AssemblyName System.Windows.Forms;",
					"$n = New-Object System.Windows.Forms.NotifyIcon;",
					"$n.Icon = [System.Drawing.SystemIcons]::Information;",
					"$n.Visible = $true;",
					`$n.ShowBalloonTip(3500, '${escapePsSingle(title)}', '${escapePsSingle(message)}', [System.Windows.Forms.ToolTipIcon]::Info);`,
					"Start-Sleep -Milliseconds 4000;",
					"$n.Dispose()",
				].join(" ");
		spawnBackground("powershell.exe", ["-NoProfile", "-WindowStyle", "Hidden", "-Command", ps], {
			windowsHide: true,
		});
	} else if (process.platform === "darwin") {
		const script = `display notification "${message.replace(/"/g, '\\"')}" with title "${title.replace(/"/g, '\\"')}" sound name "Glass"`;
		spawnBackground("osascript", ["-e", script]);
	} else if (!soundOnly) {
		spawnBackground("notify-send", [title, message]);
	}
} catch {
	// ignore notification failures
}

if (isTest) {
	process.stdout.write(`已触发写作完成提示（${title}：${message}）\n`);
}
