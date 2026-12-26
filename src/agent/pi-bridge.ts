import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import type { PiSdkModule, PiTuiModule, PiTypeBoxModule } from "./pi-types.js";

export type * from "./pi-types.js";

let cachedPi: PiSdkModule | null = null;
let cachedTui: PiTuiModule | null = null;
let cachedTypeBox: PiTypeBoxModule | null = null;

function resolveGlobalPiDir(): string {
	if (process.env.YOOP_PI_DIR && fs.existsSync(process.env.YOOP_PI_DIR)) {
		return process.env.YOOP_PI_DIR;
	}
	const candidates: string[] = [];
	if (process.env.APPDATA) {
		candidates.push(path.join(process.env.APPDATA, "npm", "node_modules", "@earendil-works", "pi-coding-agent"));
	}
	try {
		const prefix = execSync("npm prefix -g", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
		if (prefix) {
			candidates.push(path.join(prefix, "node_modules", "@earendil-works", "pi-coding-agent"));
			candidates.push(path.join(prefix, "lib", "node_modules", "@earendil-works", "pi-coding-agent"));
		}
	} catch {
		// ignore
	}
	for (const c of candidates) {
		if (fs.existsSync(path.join(c, "dist", "index.js"))) return c;
	}
	throw new Error(
		"未找到全局安装的 @earendil-works/pi-coding-agent。\n" +
			"请先安装：npm i -g @earendil-works/pi-coding-agent\n" +
			"或设置环境变量 YOOP_PI_DIR 指向其安装目录。",
	);
}

export async function loadPi(): Promise<PiSdkModule> {
	if (cachedPi) return cachedPi;
	const piDir = resolveGlobalPiDir();
	cachedPi = (await import(pathToFileURL(path.join(piDir, "dist", "index.js")).href)) as PiSdkModule;
	return cachedPi;
}

export async function loadTui(): Promise<PiTuiModule> {
	if (cachedTui) return cachedTui;
	const piDir = resolveGlobalPiDir();
	const tuiPath = path.join(piDir, "node_modules", "@earendil-works", "pi-tui", "dist", "index.js");
	if (!fs.existsSync(tuiPath)) {
		throw new Error(`未找到 @earendil-works/pi-tui：${tuiPath}`);
	}
	cachedTui = (await import(pathToFileURL(tuiPath).href)) as PiTuiModule;
	return cachedTui;
}

export async function loadTypeBox(): Promise<PiTypeBoxModule> {
	if (cachedTypeBox) return cachedTypeBox;
	const piDir = resolveGlobalPiDir();
	const tbPath = path.join(piDir, "node_modules", "typebox", "build", "index.mjs");
	if (!fs.existsSync(tbPath)) {
		throw new Error(`未找到 typebox：${tbPath}`);
	}
	cachedTypeBox = (await import(pathToFileURL(tbPath).href)) as PiTypeBoxModule;
	return cachedTypeBox;
}
