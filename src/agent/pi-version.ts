import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export interface PiEnginePolicy {
	install: string;
	supported: string;
}

export interface ParsedPiVersion {
	major: number;
	minor: number;
	patch: number;
}

const PACKAGE_JSON_PATH = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../package.json");
const VERSION_RE = /^v?(\d+)\.(\d+)\.(\d+)$/;
const COMPARATOR_RE = /^(>=|<=|>|<|=)?(\d+\.\d+\.\d+)$/;

export function loadPiEnginePolicy(): PiEnginePolicy {
	const parsed = JSON.parse(fs.readFileSync(PACKAGE_JSON_PATH, "utf8")) as { piEngine?: Partial<PiEnginePolicy> };
	const install = parsed.piEngine?.install;
	const supported = parsed.piEngine?.supported;
	if (typeof install !== "string" || !install.trim() || typeof supported !== "string" || !supported.trim()) {
		throw new Error("package.json 缺少 piEngine.install / piEngine.supported 声明");
	}
	return { install: install.trim(), supported: supported.trim() };
}

export function parsePiVersion(raw: string): ParsedPiVersion | null {
	const match = VERSION_RE.exec(raw.trim());
	if (!match) return null;
	return { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]) };
}

export function comparePiVersions(a: string, b: string): number {
	const left = parsePiVersion(a);
	const right = parsePiVersion(b);
	if (!left || !right) throw new Error(`无效的 Pi 版本号：${!left ? a : b}`);
	if (left.major !== right.major) return left.major - right.major;
	if (left.minor !== right.minor) return left.minor - right.minor;
	return left.patch - right.patch;
}

export function satisfiesPiRange(version: string, range: string): boolean {
	if (!parsePiVersion(version)) throw new Error(`无效的 Pi 版本号：${version}`);
	const comparators = range.trim().split(/\s+/).filter(Boolean);
	if (comparators.length === 0) throw new Error("Pi 受支持区间不能为空");
	for (const comparator of comparators) {
		const match = COMPARATOR_RE.exec(comparator);
		if (!match) throw new Error(`无效的 Pi 版本区间：${range}`);
		const op = match[1] ?? "=";
		const target = match[2]!;
		const diff = comparePiVersions(version, target);
		const ok =
			op === "=" ? diff === 0 : op === ">=" ? diff >= 0 : op === "<=" ? diff <= 0 : op === ">" ? diff > 0 : diff < 0;
		if (!ok) return false;
	}
	return true;
}

export function readInstalledPiVersion(piDir: string): string {
	const pkgPath = path.join(piDir, "package.json");
	if (!fs.existsSync(pkgPath)) {
		throw new Error(`Pi 引擎安装目录缺少 package.json：${piDir}（无法校验版本）`);
	}
	const parsed = JSON.parse(fs.readFileSync(pkgPath, "utf8")) as { version?: unknown };
	if (typeof parsed.version !== "string" || !parsePiVersion(parsed.version)) {
		throw new Error(`Pi 引擎 package.json 版本号无效：${pkgPath}`);
	}
	return parsed.version.trim();
}

export function assertSupportedPiVersion(piDir: string): string {
	const installed = readInstalledPiVersion(piDir);
	const policy = loadPiEnginePolicy();
	if (!satisfiesPiRange(installed, policy.supported)) {
		throw new Error(
			`Pi 引擎版本 ${installed} 不在受支持区间 ${policy.supported}。\n` +
				`请安装锁定版本：npm install -g @earendil-works/pi-coding-agent@${policy.install}`,
		);
	}
	return installed;
}
