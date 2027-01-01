import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import type { PiSdkModule, PiTuiModule, PiTypeBoxModule } from "./pi-types.js";
import { assertSupportedPiVersion, loadPiEnginePolicy } from "./pi-version.js";

export type * from "./pi-types.js";

const PI_PACKAGE_DIR = path.join("@earendil-works", "pi-coding-agent");
const PI_ENTRY_REL = path.join("dist", "index.js");

let cachedPi: PiSdkModule | null = null;
let cachedTui: PiTuiModule | null = null;
let cachedTypeBox: PiTypeBoxModule | null = null;
let piDirResolution: string | Error | null = null;

function isPiInstall(dir: string): boolean {
	return fs.existsSync(path.join(dir, PI_ENTRY_REL));
}

function piDirCandidates(): string[] {
	const candidates: string[] = [];
	if (process.env.YOOP_PI_DIR) {
		candidates.push(path.resolve(process.env.YOOP_PI_DIR));
	}
	if (process.env.APPDATA) {
		candidates.push(path.join(process.env.APPDATA, "npm", "node_modules", PI_PACKAGE_DIR));
	}
	const nodeDir = path.dirname(process.execPath);
	candidates.push(path.join(nodeDir, "node_modules", PI_PACKAGE_DIR));
	candidates.push(path.join(nodeDir, "..", "lib", "node_modules", PI_PACKAGE_DIR));
	if (process.platform !== "win32") {
		candidates.push(path.join("/usr/local/lib/node_modules", PI_PACKAGE_DIR));
		candidates.push(path.join("/usr/lib/node_modules", PI_PACKAGE_DIR));
	}
	if (os.homedir()) {
		candidates.push(path.join(os.homedir(), ".npm-global", "lib", "node_modules", PI_PACKAGE_DIR));
	}
	return candidates;
}

function findPiDir(): string {
	for (const candidate of piDirCandidates()) {
		if (isPiInstall(candidate)) return candidate;
	}
	const spawned: string[] = [];
	try {
		const prefix = execSync("npm prefix -g", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
		if (prefix) {
			spawned.push(path.join(prefix, "node_modules", PI_PACKAGE_DIR));
			spawned.push(path.join(prefix, "lib", "node_modules", PI_PACKAGE_DIR));
		}
	} catch {
		// npm not available; fall through to the error below
	}
	for (const candidate of spawned) {
		if (isPiInstall(candidate)) return candidate;
	}
	throw new Error(
		"未找到全局安装的 @earendil-works/pi-coding-agent。\n" +
			`请先安装锁定版本：npm i -g @earendil-works/pi-coding-agent@${loadPiEnginePolicy().install}\n` +
			"或设置环境变量 YOOP_PI_DIR 指向其安装目录。",
	);
}

export function resolvePiDir(): string {
	if (piDirResolution === null) {
		try {
			const dir = findPiDir();
			assertSupportedPiVersion(dir);
			piDirResolution = dir;
		} catch (err) {
			piDirResolution = err instanceof Error ? err : new Error(String(err));
		}
	}
	if (piDirResolution instanceof Error) throw piDirResolution;
	return piDirResolution;
}

export async function loadPi(): Promise<PiSdkModule> {
	if (cachedPi) return cachedPi;
	const piDir = resolvePiDir();
	cachedPi = (await import(pathToFileURL(path.join(piDir, PI_ENTRY_REL)).href)) as PiSdkModule;
	return cachedPi;
}

export async function loadTui(): Promise<PiTuiModule> {
	if (cachedTui) return cachedTui;
	const piDir = resolvePiDir();
	const tuiPath = path.join(piDir, "node_modules", "@earendil-works", "pi-tui", "dist", "index.js");
	if (!fs.existsSync(tuiPath)) {
		throw new Error(`未找到 @earendil-works/pi-tui：${tuiPath}`);
	}
	cachedTui = (await import(pathToFileURL(tuiPath).href)) as PiTuiModule;
	return cachedTui;
}

export async function loadTypeBox(): Promise<PiTypeBoxModule> {
	if (cachedTypeBox) return cachedTypeBox;
	const piDir = resolvePiDir();
	const tbPath = path.join(piDir, "node_modules", "typebox", "build", "index.mjs");
	if (!fs.existsSync(tbPath)) {
		throw new Error(`未找到 typebox：${tbPath}`);
	}
	cachedTypeBox = (await import(pathToFileURL(tbPath).href)) as PiTypeBoxModule;
	return cachedTypeBox;
}
