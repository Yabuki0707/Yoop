import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";

const ROOT = path.resolve(".");
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
const {
	CHECKSUMS_FILENAME,
	buildPowerShellCompressInvocation,
	collectReleaseItems,
	parseChecksumFile,
	sha256File,
	verifyChecksum,
	writeChecksumFile,
	writeTarGz,
} = await import("../scripts/release-utils.mjs");

function readTarEntries(tarBuffer) {
	const entries = [];
	const field = (start, length) =>
		tarBuffer.subarray(start, start + length).toString("utf8").replace(/\0[\s\S]*$/, "").trim();
	let offset = 0;
	while (offset + 512 <= tarBuffer.length) {
		const header = tarBuffer.subarray(offset, offset + 512);
		if (header.every((byte) => byte === 0)) break;
		const size = parseInt(field(offset + 124, 12) || "0", 8) || 0;
		const prefix = field(offset + 345, 155);
		const shortName = field(offset, 100);
		entries.push({
			name: prefix ? `${prefix}/${shortName}` : shortName,
			uid: field(offset + 108, 8),
			gid: field(offset + 116, 8),
			uname: field(offset + 265, 32),
			gname: field(offset + 297, 32),
			type: String.fromCharCode(tarBuffer[offset + 156] ?? 0),
			size,
		});
		offset += 512 + Math.ceil(size / 512) * 512;
	}
	return entries;
}

test("writeTarGz writes ustar entries with zeroed ownership and handles long paths", () => {
	const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-tar-"));
	try {
		const bundle = "pkg";
		const root = path.join(tmp, "stage");
		const longDir = path.join(root, bundle, "a".repeat(60), "b".repeat(60));
		fs.mkdirSync(longDir, { recursive: true });
		fs.writeFileSync(path.join(longDir, "deep.txt"), "deep", "utf8");
		const script = path.join(root, bundle, "run.sh");
		fs.writeFileSync(script, "#!/bin/sh\necho hi\n", "utf8");
		const tgz = path.join(tmp, "out.tar.gz");
		writeTarGz(root, bundle, tgz);
		const entries = readTarEntries(zlib.gunzipSync(fs.readFileSync(tgz)));
		const names = entries.map((e) => e.name);
		assert.ok(names.includes(`${bundle}/`));
		assert.ok(names.includes(`${bundle}/${"a".repeat(60)}/${"b".repeat(60)}/deep.txt`), "long path must round-trip");
		assert.ok(names.includes(`${bundle}/run.sh`));
		for (const entry of entries) {
			assert.equal(entry.uname, "");
			assert.equal(entry.gname, "");
			assert.equal(Number(entry.uid), 0);
			assert.equal(Number(entry.gid), 0);
		}
		const listing = execFileSync("tar", ["-tzf", "out.tar.gz"], { cwd: tmp, encoding: "utf8" });
		assert.ok(listing.includes(`${bundle}/${"a".repeat(60)}/${"b".repeat(60)}/deep.txt`), listing);
	} finally {
		fs.rmSync(tmp, { recursive: true, force: true });
	}
});

test("release items derive from package.json files[] plus package.json", () => {
	const items = collectReleaseItems(pkg);
	assert.ok(items.includes("package.json"));
	for (const entry of pkg.files) assert.ok(items.includes(entry));
	assert.ok(items.includes("CHANGELOG.md"), "CHANGELOG.md must ship with the package");
	assert.equal(new Set(items).size, items.length);
	assert.throws(() => collectReleaseItems({ files: [] }), /files/);
});

test("checksum file round-trips and verifies artifact hashes", () => {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-checksum-"));
	try {
		const a = path.join(dir, "a.bin");
		const b = path.join(dir, "b.bin");
		fs.writeFileSync(a, "alpha");
		fs.writeFileSync(b, "beta");
		const checksums = path.join(dir, CHECKSUMS_FILENAME);
		assert.equal(writeChecksumFile([a, b], checksums), 2);
		const map = parseChecksumFile(fs.readFileSync(checksums, "utf8"));
		assert.equal(map.get("a.bin"), sha256File(a));
		assert.equal(verifyChecksum(a, map.get("a.bin")), true);
		assert.equal(verifyChecksum(b, map.get("a.bin")), false);
		assert.throws(() => parseChecksumFile("not-a-hash  file.bin"), /格式无效/);
	} finally {
		fs.rmSync(dir, { recursive: true, force: true });
	}
});

test("PowerShell compression passes paths via env vars instead of interpolating quotes", () => {
	const invocation = buildPowerShellCompressInvocation("C:\\Users\\O'Brien\\stage", "C:\\Users\\O'Brien\\out.zip");
	assert.equal(invocation.command.includes("O'Brien"), false);
	assert.equal(invocation.env.YOOP_ZIP_SRC, "C:\\Users\\O'Brien\\stage");
	assert.equal(invocation.env.YOOP_ZIP_DST, "C:\\Users\\O'Brien\\out.zip");
	const source = fs.readFileSync(path.join(ROOT, "scripts", "package-release.mjs"), "utf8");
	assert.equal(/Compress-Archive -Path '\$\{/.test(source), false);
	if (process.platform !== "win32") return;
	const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-quote-"));
	try {
		const stageDir = path.join(tmp, "O'Brien stage");
		const zipPath = path.join(tmp, "O'Brien out.zip");
		fs.mkdirSync(stageDir, { recursive: true });
		fs.writeFileSync(path.join(stageDir, "hello.txt"), "hi", "utf8");
		const inv = buildPowerShellCompressInvocation(stageDir, zipPath);
		execFileSync("powershell.exe", ["-NoProfile", "-Command", inv.command], {
			env: { ...process.env, ...inv.env },
			stdio: "pipe",
		});
		assert.equal(fs.existsSync(zipPath), true, "Compress-Archive must handle apostrophes in paths");
	} finally {
		fs.rmSync(tmp, { recursive: true, force: true });
	}
});

test("check-release accepts the repository state", () => {
	const res = spawnSync(process.execPath, [path.join(ROOT, "scripts", "check-release.mjs")], {
		cwd: ROOT,
		encoding: "utf8",
	});
	assert.equal(res.status, 0, res.stderr || res.stdout);
	assert.match(res.stdout, /Release check passed/);
});

test("check-release accepts a fresh checkout before build output exists", () => {
	const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-release-clean-"));
	const skip = new Set([".git", "node_modules", "dist", "release-assets"]);
	try {
		fs.cpSync(ROOT, tmp, {
			recursive: true,
			filter: (src) => {
				const rel = path.relative(ROOT, src);
				const top = rel.split(path.sep)[0] ?? "";
				return !skip.has(top);
			},
		});
		assert.equal(fs.existsSync(path.join(tmp, "dist")), false, "fixture must not contain dist");
		const res = spawnSync(process.execPath, [path.join(ROOT, "scripts", "check-release.mjs"), "--root", tmp], {
			encoding: "utf8",
		});
		assert.equal(res.status, 0, res.stderr || res.stdout);
		assert.match(res.stdout, /Release check passed/);
	} finally {
		fs.rmSync(tmp, { recursive: true, force: true });
	}
});

test("check-release rejects stale version references across install scripts, READMEs, lock and changelog", () => {
	const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-release-"));
	try {
		const nextPkg = { ...pkg, version: "9.9.9" };
		fs.writeFileSync(path.join(tmp, "package.json"), JSON.stringify(nextPkg, null, 2));
		for (const rel of ["install.sh", "install.ps1", "package-lock.json", "README.md", "CHANGELOG.md"]) {
			fs.copyFileSync(path.join(ROOT, rel), path.join(tmp, rel));
		}
		fs.mkdirSync(path.join(tmp, "docs", "readme"), { recursive: true });
		for (const name of fs.readdirSync(path.join(ROOT, "docs", "readme"))) {
			fs.copyFileSync(path.join(ROOT, "docs", "readme", name), path.join(tmp, "docs", "readme", name));
		}
		fs.mkdirSync(path.join(tmp, ".github", "workflows"), { recursive: true });
		fs.copyFileSync(
			path.join(ROOT, ".github", "workflows", "ci.yml"),
			path.join(tmp, ".github", "workflows", "ci.yml"),
		);
		const res = spawnSync(process.execPath, [path.join(ROOT, "scripts", "check-release.mjs"), "--root", tmp], {
			encoding: "utf8",
		});
		assert.notEqual(res.status, 0);
		const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
		const curTagRe = escapeRe(`v${pkg.version}`);
		const curVerRe = escapeRe(pkg.version);
		assert.match(res.stderr, new RegExp(`install\\.sh: VERSION 默认值 ${curTagRe} ≠ v9\\.9\\.9`));
		assert.match(res.stderr, new RegExp(`install\\.ps1: \\$Version 默认值 ${curTagRe} ≠ v9\\.9\\.9`));
		assert.match(res.stderr, /README\.md: 缺少 releases\/tag\/v9\.9\.9/);
		assert.match(res.stderr, /CHANGELOG\.md: 缺少 "## v9\.9\.9"/);
		assert.match(res.stderr, new RegExp(`package-lock\\.json: 顶层 version ${curVerRe} ≠ 9\\.9\\.9`));
	} finally {
		fs.rmSync(tmp, { recursive: true, force: true });
	}
});

test("package-release builds archive + checksums and check-release --artifacts verifies them", () => {
	const tag = `v${pkg.version}`;
	const bundle = `yoop-${tag}`;
	const outDir = path.join(ROOT, "release-assets");
	const res = spawnSync(process.execPath, [path.join(ROOT, "scripts", "package-release.mjs")], {
		cwd: ROOT,
		encoding: "utf8",
	});
	assert.equal(res.status, 0, res.stderr || res.stdout);
	const zipPath = path.join(outDir, `${bundle}.zip`);
	const tgzPath = path.join(outDir, `${bundle}.tar.gz`);
	const checksumsPath = path.join(outDir, CHECKSUMS_FILENAME);
	for (const file of [zipPath, tgzPath, checksumsPath]) assert.equal(fs.existsSync(file), true, `missing ${file}`);
	const checksums = parseChecksumFile(fs.readFileSync(checksumsPath, "utf8"));
	assert.equal(verifyChecksum(zipPath, checksums.get(`${bundle}.zip`)), true);
	assert.equal(verifyChecksum(tgzPath, checksums.get(`${bundle}.tar.gz`)), true);
	assert.equal(fs.existsSync(path.join(outDir, "stage")), false, "stage directory must be cleaned up");
	const listing = execFileSync("tar", ["-tzf", `${bundle}.tar.gz`], { cwd: outDir, encoding: "utf8" });
	for (const required of [
		`${bundle}/CHANGELOG.md`,
		`${bundle}/package.json`,
		`${bundle}/install.sh`,
		`${bundle}/install.ps1`,
		`${bundle}/AGENTS.md`,
		`${bundle}/LICENSE`,
		`${bundle}/README.md`,
		`${bundle}/dist/cli.js`,
		`${bundle}/data/skills/web-search/SKILL.md`,
		`${bundle}/external-skill/yoop/SKILL.md`,
		`${bundle}/docs/README.md`,
	]) {
		assert.ok(listing.includes(required), `tarball missing ${required}`);
	}
	assert.equal(listing.includes(".js.map"), false, "release archive must not ship source maps");
	const entries = readTarEntries(zlib.gunzipSync(fs.readFileSync(tgzPath)));
	assert.ok(entries.length > 0, "tarball must contain entries");
	for (const entry of entries) {
		assert.equal(entry.uname, "", `${entry.name} must not carry a local user name`);
		assert.equal(entry.gname, "", `${entry.name} must not carry a local group name`);
		assert.equal(Number(entry.uid), 0, `${entry.name} must not carry a local uid`);
		assert.equal(Number(entry.gid), 0, `${entry.name} must not carry a local gid`);
	}
	const verify = spawnSync(
		process.execPath,
		[path.join(ROOT, "scripts", "check-release.mjs"), "--artifacts"],
		{ cwd: ROOT, encoding: "utf8" },
	);
	assert.equal(verify.status, 0, verify.stderr || verify.stdout);
});

test("install scripts pin Pi, check the supported range, and verify release checksums", () => {
	const sh = fs.readFileSync(path.join(ROOT, "install.sh"), "utf8");
	const ps1 = fs.readFileSync(path.join(ROOT, "install.ps1"), "utf8");
	for (const text of [sh, ps1]) {
		assert.match(text, /@earendil-works\/pi-coding-agent@/);
		assert.match(text, /SHA256SUMS/);
	}
	assert.match(sh, /npm install -g "@earendil-works\/pi-coding-agent@\$\{PI_VERSION\}"/);
	assert.match(ps1, /npm install -g "@earendil-works\/pi-coding-agent@\$PiVersion"/);
	assert.match(sh, /sha256sum/);
	assert.match(ps1, /Get-FileHash -Path \$zipPath -Algorithm SHA256/);
});
