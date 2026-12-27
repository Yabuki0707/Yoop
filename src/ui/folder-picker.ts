import { execFileSync } from "node:child_process";
import os from "node:os";
import path from "node:path";

export type PickDirectoryResult =
	| { ok: true; path: string }
	| { ok: false; cancelled: true }
	| { ok: false; cancelled: false; error: string };

export type ExecFileSyncLike = (
	file: string,
	args: readonly string[],
	options: { encoding: "utf8"; stdio: ["ignore", "pipe", "pipe"] },
) => string;

export interface PickDirectoryOptions {
	title?: string | undefined;
	platform?: NodeJS.Platform | undefined;
	execFileSyncImpl?: ExecFileSyncLike | undefined;
}

export function normalizePickedPath(raw: string | null | undefined): string | null {
	if (!raw) return null;
	let s = raw.trim();
	if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
		s = s.slice(1, -1).trim();
	}
	if (!s) return null;
	if (s === "~") return path.resolve(os.homedir());
	if (s.startsWith("~/") || s.startsWith("~\\")) {
		const parts = s.slice(2).split(/[\\/]+/).filter(Boolean);
		return path.resolve(path.join(os.homedir(), ...parts));
	}
	return path.resolve(s);
}

const WIN_FOLDER_DIALOG_PS = (title: string): string => {
	const safeTitle = title.replace(/'/g, "''");
	return `
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$title = '${safeTitle}'
$csharp = @'
using System;
using System.Runtime.InteropServices;
public static class YoopFolderPicker {
  [ComImport, Guid("DC1C5A9C-E88A-4dde-A5A1-60F82A20AEF7")]
  private class FileOpenDialogRCW {}
  [ComImport, Guid("42f85136-db7e-439c-85f1-e4075d135fc8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  private interface IFileOpenDialog {
    [PreserveSig] int Show(IntPtr parent);
    void SetFileTypes(); void SetFileTypeIndex(); void GetFileTypeIndex();
    void Advise(); void Unadvise();
    void SetOptions(uint fos);
    void GetOptions(out uint fos);
    void SetDefaultFolder(); void SetFolder(); void GetFolder(); void GetCurrentSelection();
    void SetFileName(); void GetFileName();
    void SetTitle([MarshalAs(UnmanagedType.LPWStr)] string title);
    void SetOkButtonLabel(); void SetFileNameLabel();
    void GetResult(out IShellItem ppsi);
  }
  [ComImport, Guid("43826D1E-E718-42EE-BC55-A1E261C37BFE"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  private interface IShellItem {
    void BindToHandler(); void GetParent();
    void GetDisplayName(uint sigdnName, out IntPtr ppszName);
  }
  public static string Pick(string title) {
    IFileOpenDialog dlg = (IFileOpenDialog)new FileOpenDialogRCW();
    uint opts;
    dlg.GetOptions(out opts);
    dlg.SetOptions(opts | 0x20u | 0x40u);
    if (!string.IsNullOrEmpty(title)) dlg.SetTitle(title);
    if (dlg.Show(IntPtr.Zero) != 0) return "";
    IShellItem item;
    dlg.GetResult(out item);
    IntPtr psz;
    item.GetDisplayName(0x80058000u, out psz);
    try { return Marshal.PtrToStringUni(psz) ?? ""; }
    finally { Marshal.FreeCoTaskMem(psz); }
  }
}
'@
try {
  Add-Type -TypeDefinition $csharp -Language CSharp -ErrorAction Stop | Out-Null
  $picked = [YoopFolderPicker]::Pick($title)
  if ($picked) { [Console]::Out.Write($picked) }
} catch {
  Add-Type -AssemblyName System.Windows.Forms | Out-Null
  $owner = New-Object System.Windows.Forms.Form
  $owner.TopMost = $true
  $dlg = New-Object System.Windows.Forms.FolderBrowserDialog
  $dlg.Description = $title
  $dlg.ShowNewFolderButton = $true
  if ($dlg.ShowDialog($owner) -eq [System.Windows.Forms.DialogResult]::OK) {
    [Console]::Out.Write($dlg.SelectedPath)
  }
  $owner.Dispose()
}
`.trim();
};

export function pickDirectoryNative(options: PickDirectoryOptions = {}): PickDirectoryResult {
	const title = options.title ?? "选择文件夹";
	const platform = options.platform ?? process.platform;
	const exec = options.execFileSyncImpl ?? ((file, args, opts) => execFileSync(file, args, opts));

	try {
		if (platform === "win32") {
			const out = exec(
				"powershell.exe",
				["-NoProfile", "-STA", "-Command", WIN_FOLDER_DIALOG_PS(title)],
				{ encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
			).trim();
			return out ? { ok: true, path: out } : { ok: false, cancelled: true };
		}

		if (platform === "darwin") {
			const safe = title.replace(/"/g, '\\"');
			const out = exec(
				"osascript",
				["-e", `POSIX path of (choose folder with prompt "${safe}")`],
				{ encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
			)
				.trim()
				.replace(/\/+$/, "");
			return out ? { ok: true, path: out } : { ok: false, cancelled: true };
		}

		try {
			const out = exec(
				"zenity",
				["--file-selection", "--directory", `--title=${title}`],
				{ encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
			).trim();
			return out ? { ok: true, path: out } : { ok: false, cancelled: true };
		} catch (err) {
			const code = (err as { code?: string; status?: number }).code;
			const status = (err as { status?: number }).status;
			if (status === 1) return { ok: false, cancelled: true };
			if (code !== "ENOENT") throw err;
			const out = exec(
				"kdialog",
				["--getexistingdirectory", os.homedir(), "--title", title],
				{ encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
			).trim();
			return out ? { ok: true, path: out } : { ok: false, cancelled: true };
		}
	} catch (err) {
		const status = (err as { status?: number }).status;
		if (platform !== "win32" && status === 1) {
			return { ok: false, cancelled: true };
		}
		return { ok: false, cancelled: false, error: err instanceof Error ? err.message : String(err) };
	}
}
