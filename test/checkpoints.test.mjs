import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const TMP_HOME = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-cp-home-"));
const TMP_ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-cp-root-"));
process.env.YOOP_HOME = TMP_HOME;

const { CheckpointStore } = await import("../dist/core/checkpoints.js");

function makeProject(name) {
	const dir = fs.mkdtempSync(path.join(TMP_ROOT, `${name}-`));
	fs.mkdirSync(path.join(dir, ".yoop"), { recursive: true });
	return dir;
}

function checkpointDir(proj) {
	return path.join(proj, ".yoop", "checkpoints");
}

function writeRawCheckpoint(proj, fileName, data) {
	const dir = checkpointDir(proj);
	fs.mkdirSync(dir, { recursive: true });
	fs.writeFileSync(path.join(dir, fileName), JSON.stringify(data), "utf8");
}

test("checkpoints preserve raw bytes so GBK/UTF-16 files are restored losslessly", () => {
	const proj = makeProject("bug05");
	const file = path.join(proj, "gbk.txt");
	const original = Buffer.from("c4e3bac30a", "hex");
	fs.writeFileSync(file, original);

	const store = new CheckpointStore(proj);
	const cp = store.capture(file, "write", "write gbk.txt");
	fs.writeFileSync(file, Buffer.from("utf8 replacement", "utf8"));
	store.markAfterMutation(file);

	const res = store.undoLatest();
	assert.equal(res.ok, true);
	assert.equal(res.undoneIds.includes(cp.id), true);
	assert.deepEqual(fs.readFileSync(file), original);
});

test("malformed or out-of-project checkpoint entries are rejected at load and never touched", () => {
	const proj = makeProject("sec05");
	const outsideFile = path.join(TMP_ROOT, "sec05-outside-secret.txt");
	fs.writeFileSync(outsideFile, "keep me", "utf8");
	const insideFile = path.join(proj, "inside.md");
	fs.writeFileSync(insideFile, "inside", "utf8");

	writeRawCheckpoint(proj, "000000000000001_badmissing.json", {
		id: "badmissing",
		timestamp: 1,
		toolName: "write",
		filePath: insideFile,
		relPath: "inside.md",
		summary: "missing existed",
	});
	writeRawCheckpoint(proj, "000000000000002_badcontent.json", {
		id: "badcontent",
		timestamp: 2,
		toolName: "write",
		filePath: insideFile,
		relPath: "inside.md",
		existed: true,
		summary: "missing before content",
	});
	writeRawCheckpoint(proj, "000000000000003_outside.json", {
		id: "outside",
		timestamp: 3,
		toolName: "write",
		filePath: outsideFile,
		relPath: "inside.md",
		existed: false,
		summary: "outside target",
	});
	writeRawCheckpoint(proj, "000000000000004_outsideexisting.json", {
		id: "outsideexisting",
		timestamp: 4,
		toolName: "write",
		filePath: outsideFile,
		relPath: "inside.md",
		existed: true,
		beforeContentBase64: Buffer.from("overwritten").toString("base64"),
		summary: "outside overwrite",
	});
	writeRawCheckpoint(proj, "000000000000005_relmismatch.json", {
		id: "relmismatch",
		timestamp: 5,
		toolName: "write",
		filePath: insideFile,
		relPath: "fake.md",
		existed: false,
		summary: "rel mismatch",
	});
	writeRawCheckpoint(proj, "000000000000006_good.json", {
		id: "good",
		timestamp: 6,
		toolName: "write",
		filePath: path.join(proj, "new.md"),
		relPath: "new.md",
		existed: false,
		summary: "valid new file",
	});

	const legacyFile = path.join(proj, ".yoop", "checkpoints.json");
	fs.writeFileSync(
		legacyFile,
		JSON.stringify([
			{
				id: "legacy",
				timestamp: 7,
				toolName: "write",
				filePath: outsideFile,
				relPath: "inside.md",
				existed: true,
				beforeContent: "legacy overwrite",
				summary: "legacy",
			},
		]),
		"utf8",
	);

	const store = new CheckpointStore(proj);
	const list = store.list();
	assert.deepEqual(list.map((cp) => cp.id), ["good"]);
	assert.equal(store.size(), 1);
	assert.equal(store.undoTo("badmissing").ok, false);
	assert.equal(store.undoTo("outside").ok, false);
	assert.equal(store.undoTo("outsideexisting").ok, false);
	assert.equal(store.undoTo("relmismatch").ok, false);
	assert.equal(store.undoTo("legacy").ok, false);
	assert.equal(fs.readFileSync(outsideFile, "utf8"), "keep me");
	assert.equal(fs.readFileSync(insideFile, "utf8"), "inside");
});

test("undo refuses to overwrite manual edits with STALE and can force after confirmation", () => {
	const proj = makeProject("blin11");
	const file = path.join(proj, "chapter.md");
	fs.writeFileSync(file, "作者原稿", "utf8");

	const store = new CheckpointStore(proj);
	store.capture(file, "edit", "edit chapter.md");
	fs.writeFileSync(file, "AI 修改稿", "utf8");
	store.markAfterMutation(file);
	fs.writeFileSync(file, "作者手动润色稿", "utf8");

	const stale = store.undoLatest();
	assert.equal(stale.ok, false);
	assert.equal(stale.code, "STALE");
	assert.deepEqual(stale.staleFiles, [file]);
	assert.equal(fs.readFileSync(file, "utf8"), "作者手动润色稿");

	const forced = store.undoLatest({ force: true });
	assert.equal(forced.ok, true);
	assert.equal(fs.readFileSync(file, "utf8"), "作者原稿");
});

test("undo validates every target before mutating any file", () => {
	const proj = makeProject("atomicundo");
	const fileA = path.join(proj, "a.md");
	const fileB = path.join(proj, "b.md");
	fs.writeFileSync(fileA, "a0", "utf8");
	fs.writeFileSync(fileB, "b0", "utf8");

	const store = new CheckpointStore(proj);
	const cpA = store.capture(fileA, "edit");
	fs.writeFileSync(fileA, "a1", "utf8");
	store.markAfterMutation(fileA);
	const cpB = store.capture(fileB, "edit");
	fs.writeFileSync(fileB, "b1", "utf8");
	store.markAfterMutation(fileB);

	fs.writeFileSync(fileB, "b-manual", "utf8");
	const stale = store.undoTo(cpA.id);
	assert.equal(stale.ok, false);
	assert.equal(stale.code, "STALE");
	assert.deepEqual(stale.staleFiles, [fileB]);
	assert.equal(fs.readFileSync(fileA, "utf8"), "a1");
	assert.equal(fs.readFileSync(fileB, "utf8"), "b-manual");

	const forced = store.undoTo(cpA.id, { force: true });
	assert.equal(forced.ok, true);
	assert.ok(forced.undoneIds.includes(cpA.id));
	assert.ok(forced.undoneIds.includes(cpB.id));
	assert.equal(fs.readFileSync(fileA, "utf8"), "a0");
	assert.equal(fs.readFileSync(fileB, "utf8"), "b0");
});

test("checkpoints use independent files, refresh across windows, and add .gitignore", () => {
	const proj = makeProject("arc07");
	const f1 = path.join(proj, "one.md");
	const f2 = path.join(proj, "two.md");
	fs.writeFileSync(f1, "one", "utf8");
	fs.writeFileSync(f2, "two", "utf8");

	const storeA = new CheckpointStore(proj);
	storeA.capture(f1, "write");
	assert.equal(fs.existsSync(path.join(proj, ".yoop", "checkpoints.json")), false);

	const dir = checkpointDir(proj);
	const files = fs.readdirSync(dir);
	assert.equal(files.filter((n) => n.endsWith(".json")).length, 1);
	const parsed = JSON.parse(fs.readFileSync(path.join(dir, files.find((n) => n.endsWith(".json"))), "utf8"));
	assert.equal(typeof parsed.id, "string");
	assert.equal(parsed.filePath, f1);

	const gitignore = fs.readFileSync(path.join(dir, ".gitignore"), "utf8");
	assert.match(gitignore, /检查点/);
	assert.match(gitignore, /^\*/m);

	const storeB = new CheckpointStore(proj);
	assert.equal(storeB.list().length, 1);
	storeB.capture(f2, "write");
	assert.equal(storeA.list().length, 2);
});

test("checkpoint count and total byte budget evict oldest entries", () => {
	const proj = makeProject("arc07-budget");
	const dir = checkpointDir(proj);
	const store = new CheckpointStore(proj);
	const firstIds = [];
	for (let i = 0; i < 45; i++) {
		const cp = store.capture(path.join(proj, `small-${i}.md`), "write");
		if (i === 0) firstIds.push(cp.id);
	}
	assert.equal(store.list().length, 40);
	assert.equal(store.list().some((cp) => cp.id === firstIds[0]), false);
	assert.equal(fs.readdirSync(dir).filter((n) => n.endsWith(".json")).length, 40);

	const bigProj = makeProject("arc07-big");
	const bigStore = new CheckpointStore(bigProj);
	const bigFiles = [];
	for (let i = 0; i < 3; i++) {
		const file = path.join(bigProj, `big-${i}.md`);
		fs.writeFileSync(file, "x".repeat(1_500_000), "utf8");
		bigFiles.push(file);
		bigStore.capture(file, "write");
	}
	const bigList = bigStore.list();
	assert.equal(bigList.length, 2);
	assert.equal(bigList.some((cp) => cp.filePath === bigFiles[0]), false);
	const totalBytes = fs
		.readdirSync(checkpointDir(bigProj))
		.filter((n) => n.endsWith(".json"))
		.reduce((sum, n) => sum + fs.statSync(path.join(checkpointDir(bigProj), n)).size, 0);
	assert.ok(totalBytes <= 4 * 1024 * 1024, `total checkpoint bytes ${totalBytes} exceeded budget`);
});

test.after(() => {
	fs.rmSync(TMP_HOME, { recursive: true, force: true });
	fs.rmSync(TMP_ROOT, { recursive: true, force: true });
});
