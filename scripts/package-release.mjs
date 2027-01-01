#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
	buildPowerShellCompressInvocation,
	buildTarOwnerArgs,
	CHECKSUMS_FILENAME,
	collectReleaseItems,
	writeChecksumFile,
} from "./release-utils.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
const versionTag = `v${pkg.version}`;
const bundleName = `yoop-${versionTag}`;
const outDir = path.join(ROOT, "release-assets");
const stageRoot = path.join(outDir, "stage");
const stageDir = path.join(stageRoot, bundleName);

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(stageDir, { recursive: true });

function copyRecursive(src, dst) {
	const stat = fs.statSync(src);
	if (stat.isDirectory()) {
		fs.mkdirSync(dst, { recursive: true });
		for (const entry of fs.readdirSync(src)) {
			copyRecursive(path.join(src, entry), path.join(dst, entry));
		}
	} else {
		fs.copyFileSync(src, dst);
	}
}

for (const item of collectReleaseItems(pkg)) {
	const src = path.join(ROOT, item);
	if (!fs.existsSync(src)) throw new Error(`发布清单缺少文件：${item}`);
	copyRecursive(src, path.join(stageDir, item));
}

const winDoubleClick = [
	"@echo off",
	"chcp 65001 >nul",
	"powershell -NoProfile -ExecutionPolicy Bypass -File \"%~dp0install.ps1\" -LocalDir \"%~dp0\"",
	"echo.",
	"pause",
	"",
].join("\r\n");
fs.writeFileSync(path.join(stageDir, "双击安装-Windows.cmd"), winDoubleClick, "utf8");

const zipPath = path.join(outDir, `${bundleName}.zip`);
const tgzPath = path.join(outDir, `${bundleName}.tar.gz`);

if (process.platform === "win32") {
	const ps = buildPowerShellCompressInvocation(stageDir, zipPath);
	execFileSync("powershell.exe", ["-NoProfile", "-Command", ps.command], {
		stdio: "inherit",
		env: { ...process.env, ...ps.env },
	});
} else {
	execFileSync("zip", ["-rq", zipPath, bundleName], { cwd: stageRoot, stdio: "inherit" });
}

const tarVersion = execFileSync("tar", ["--version"], { encoding: "utf8" });
execFileSync("tar", [...buildTarOwnerArgs(tarVersion), "-czf", `../${bundleName}.tar.gz`, bundleName], {
	cwd: stageRoot,
	stdio: "inherit",
});
fs.rmSync(stageRoot, { recursive: true, force: true });

const checksumsPath = path.join(outDir, CHECKSUMS_FILENAME);
writeChecksumFile([tgzPath, zipPath], checksumsPath);

console.log(`Release artifacts created:\n  - ${zipPath}\n  - ${tgzPath}\n  - ${checksumsPath}`);
