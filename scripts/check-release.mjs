#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CHECKSUMS_FILENAME, parseChecksumFile, verifyChecksum } from "./release-utils.mjs";

const args = process.argv.slice(2);
const rootArg = args.indexOf("--root");
const ROOT =
	rootArg >= 0 && args[rootArg + 1]
		? path.resolve(args[rootArg + 1])
		: path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const checkArtifacts = args.includes("--artifacts");

const issues = [];

function readText(rel) {
	const file = path.join(ROOT, rel);
	if (!fs.existsSync(file)) {
		issues.push(`缺少文件：${rel}`);
		return null;
	}
	return fs.readFileSync(file, "utf8");
}

function expectPattern(text, rel, re, label) {
	const match = re.exec(text);
	if (!match) {
		issues.push(`${rel}: 未找到${label}`);
		return null;
	}
	return match[1];
}

const pkgText = readText("package.json");
let pkg = null;
try {
	pkg = pkgText ? JSON.parse(pkgText) : null;
} catch (err) {
	issues.push(`package.json: 无效 JSON（${err.message}）`);
}

if (pkg) {
	const version = typeof pkg.version === "string" ? pkg.version.trim() : "";
	const tag = `v${version}`;
	if (!/^\d+\.\d+\.\d+$/.test(version)) issues.push(`package.json: version 无效（${pkg.version}）`);

	const piEngine = pkg.piEngine ?? {};
	const piInstall = typeof piEngine.install === "string" ? piEngine.install.trim() : "";
	const piSupported = typeof piEngine.supported === "string" ? piEngine.supported.trim() : "";
	const rangeMatch = /^>=([^\s]+)\s+<([^\s]+)$/.exec(piSupported);
	if (!piInstall) issues.push("package.json: 缺少 piEngine.install");
	if (!rangeMatch) issues.push(`package.json: piEngine.supported 必须是 ">=min <max" 区间（当前：${piSupported || "空"}）`);
	const [, piMin, piMax] = rangeMatch ?? [];

	// install.sh
	const installSh = readText("install.sh");
	if (installSh) {
		const shVersion = expectPattern(installSh, "install.sh", /^VERSION="\$\{YOOP_VERSION:-([^}]+)\}"/m, "VERSION 默认值");
		if (shVersion && shVersion !== tag) issues.push(`install.sh: VERSION 默认值 ${shVersion} ≠ ${tag}`);
		const shPi = expectPattern(installSh, "install.sh", /^PI_VERSION="([^"]+)"/m, "PI_VERSION");
		if (shPi && shPi !== piInstall) issues.push(`install.sh: PI_VERSION ${shPi} ≠ ${piInstall}`);
		const shMin = expectPattern(installSh, "install.sh", /^PI_MIN_VERSION="([^"]+)"/m, "PI_MIN_VERSION");
		if (shMin && shMin !== piMin) issues.push(`install.sh: PI_MIN_VERSION ${shMin} ≠ ${piMin}`);
		const shMax = expectPattern(installSh, "install.sh", /^PI_MAX_VERSION_EXCLUSIVE="([^"]+)"/m, "PI_MAX_VERSION_EXCLUSIVE");
		if (shMax && shMax !== piMax) issues.push(`install.sh: PI_MAX_VERSION_EXCLUSIVE ${shMax} ≠ ${piMax}`);
		if (!/^\s*curl -fsSL .*SHA256SUMS/m.test(installSh) || !/sha256sum|shasum -a 256/.test(installSh)) {
			issues.push("install.sh: 缺少 release 归档 SHA-256 校验");
		}
	}

	// install.ps1
	const installPs1 = readText("install.ps1");
	if (installPs1) {
		const psVersion = expectPattern(installPs1, "install.ps1", /\[string\]\$Version\s*=\s*"([^"]+)"/, "$Version 默认值");
		if (psVersion && psVersion !== tag) issues.push(`install.ps1: $Version 默认值 ${psVersion} ≠ ${tag}`);
		const psPi = expectPattern(installPs1, "install.ps1", /^\$PiVersion\s*=\s*"([^"]+)"/m, "$PiVersion");
		if (psPi && psPi !== piInstall) issues.push(`install.ps1: $PiVersion ${psPi} ≠ ${piInstall}`);
		const psMin = expectPattern(installPs1, "install.ps1", /^\$PiMinVersion\s*=\s*"([^"]+)"/m, "$PiMinVersion");
		if (psMin && psMin !== piMin) issues.push(`install.ps1: $PiMinVersion ${psMin} ≠ ${piMin}`);
		const psMax = expectPattern(
			installPs1,
			"install.ps1",
			/^\$PiMaxVersionExclusive\s*=\s*"([^"]+)"/m,
			"$PiMaxVersionExclusive",
		);
		if (psMax && psMax !== piMax) issues.push(`install.ps1: $PiMaxVersionExclusive ${psMax} ≠ ${piMax}`);
		if (!/Get-FileHash\b[^\n]*-Algorithm\s+SHA256/i.test(installPs1) || !/SHA256SUMS/.test(installPs1)) {
			issues.push("install.ps1: 缺少 release 归档 SHA-256 校验");
		}
	}

	// package-lock.json
	const lockText = readText("package-lock.json");
	if (lockText) {
		try {
			const lock = JSON.parse(lockText);
			if (lock.version !== version) issues.push(`package-lock.json: 顶层 version ${lock.version} ≠ ${version}`);
			const rootLockVersion = lock.packages?.[""]?.version;
			if (rootLockVersion !== version) issues.push(`package-lock.json: packages[""].version ${rootLockVersion} ≠ ${version}`);
		} catch (err) {
			issues.push(`package-lock.json: 无效 JSON（${err.message}）`);
		}
	}

	// READMEs (root + 16 localized)
	const readmeFiles = ["README.md"];
	const readmeDir = path.join(ROOT, "docs", "readme");
	if (fs.existsSync(readmeDir)) {
		for (const name of fs.readdirSync(readmeDir).filter((n) => /^README\..+\.md$/.test(n)).sort()) {
			readmeFiles.push(`docs/readme/${name}`);
		}
	}
	for (const rel of readmeFiles) {
		const text = readText(rel);
		if (!text) continue;
		if (!text.includes(`releases/tag/${tag}`)) issues.push(`${rel}: 缺少 releases/tag/${tag} 链接`);
		if (!text.includes(`yoop-${tag}.zip`)) issues.push(`${rel}: 缺少 yoop-${tag}.zip 下载名`);
		const seen = new Set(text.match(/v\d+\.\d+\.\d+/g) ?? []);
		for (const found of seen) {
			if (found !== tag) issues.push(`${rel}: 版本引用 ${found} ≠ ${tag}`);
		}
	}

	// CHANGELOG
	const changelog = readText("CHANGELOG.md");
	if (changelog && !new RegExp(`^## ${tag}\\b`, "m").test(changelog)) {
		issues.push(`CHANGELOG.md: 缺少 "## ${tag}" 版本条目`);
	}

	// package files
	if (!Array.isArray(pkg.files) || pkg.files.length === 0) {
		issues.push("package.json: files[] 不能为空");
	} else {
		for (const required of ["CHANGELOG.md", "AGENTS.md", "LICENSE", "README.md", "install.sh", "install.ps1"]) {
			if (!pkg.files.includes(required)) issues.push(`package.json: files[] 缺少 ${required}`);
		}
		// 构建产物目录由 tsconfig 的 outDir 生成，检出时可能尚未构建
		let buildOutDir = "";
		const tsconfigFile = path.join(ROOT, "tsconfig.json");
		if (fs.existsSync(tsconfigFile)) {
			try {
				buildOutDir = JSON.parse(fs.readFileSync(tsconfigFile, "utf8")).compilerOptions?.outDir ?? "";
			} catch (err) {
				issues.push(`tsconfig.json: 无效 JSON（${err.message}）`);
			}
		}
		for (const item of pkg.files) {
			if (buildOutDir && path.normalize(item) === path.normalize(buildOutDir)) continue;
			if (!fs.existsSync(path.join(ROOT, item))) issues.push(`package.json: files[] 条目不存在：${item}`);
		}
	}

	// 测试目录敏感痕迹门禁：不得残留内部条目编号、决策编号或修复批次前缀
	const testDir = path.join(ROOT, "test");
	if (fs.existsSync(testDir)) {
		const traces = [
			["内部编号", /\b(?:SEC|ARC|BUG|BLIN|GAP|PERF|STD)-\d{1,2}\b/],
			["决策编号", /\bD[1-9]=[A-D]\b/],
			["批次前缀", /\bp[1-7][-_]/],
		];
		const testNames = fs.readdirSync(testDir);
		for (const name of testNames) {
			for (const [label, re] of traces) {
				if (re.test(name)) issues.push(`test/${name}: 文件名含${label}`);
			}
		}
		for (const name of testNames.filter((n) => n.endsWith(".test.mjs"))) {
			const text = fs.readFileSync(path.join(testDir, name), "utf8");
			for (const [label, re] of traces) {
				const match = re.exec(text);
				if (match) issues.push(`test/${name}: 内容含${label}（${match[0]}）`);
			}
		}
	}

	// CI
	const ciText = readText(path.join(".github", "workflows", "ci.yml"));
	if (ciText) {
		if (!ciText.includes(`@earendil-works/pi-coding-agent@${piInstall}`)) {
			issues.push(`ci.yml: 未固定安装 Pi 版本 @earendil-works/pi-coding-agent@${piInstall}`);
		}
		if (/npm install -g @earendil-works\/pi-coding-agent(?!@)/.test(ciText)) {
			issues.push("ci.yml: 存在未固定版本的 Pi 安装命令");
		}
		if (!/windows-latest/.test(ciText)) issues.push("ci.yml: 缺少 windows-latest 任务");
		if (!/22\.19\.0/.test(ciText)) issues.push("ci.yml: 缺少 Node 22.19.0");
	}

	// Release artifacts
	if (checkArtifacts) {
		const outDir = path.join(ROOT, "release-assets");
		const bundle = `yoop-${tag}`;
		const artifacts = [path.join(outDir, `${bundle}.zip`), path.join(outDir, `${bundle}.tar.gz`)];
		const checksumsPath = path.join(outDir, CHECKSUMS_FILENAME);
		if (!fs.existsSync(checksumsPath)) {
			issues.push(`release-assets: 缺少 ${CHECKSUMS_FILENAME}`);
		} else {
			const checksums = parseChecksumFile(fs.readFileSync(checksumsPath, "utf8"));
			for (const artifact of artifacts) {
				const name = path.basename(artifact);
				if (!fs.existsSync(artifact)) {
					issues.push(`release-assets: 缺少 ${name}`);
					continue;
				}
				const expected = checksums.get(name);
				if (!expected) issues.push(`${CHECKSUMS_FILENAME}: 缺少 ${name} 条目`);
				else if (!verifyChecksum(artifact, expected)) issues.push(`${CHECKSUMS_FILENAME}: ${name} 哈希不匹配`);
			}
		}
	}
}

if (issues.length > 0) {
	console.error(`Release check failed (${issues.length} issue${issues.length > 1 ? "s" : ""}):`);
	for (const issue of issues) console.error(`  - ${issue}`);
	process.exit(1);
}

console.log(`Release check passed${pkg ? ` (yoop v${pkg.version})` : ""}.`);
