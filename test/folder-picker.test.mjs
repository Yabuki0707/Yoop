import test from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";

const { normalizePickedPath, pickDirectoryNative } = await import("../dist/ui/folder-picker.js");

test("normalizePickedPath trims quotes, expands tilde, and rejects empty input", () => {
	assert.equal(normalizePickedPath(""), null);
	assert.equal(normalizePickedPath("   "), null);
	assert.equal(normalizePickedPath('""'), null);
	assert.equal(normalizePickedPath("''"), null);

	const home = os.homedir();
	assert.equal(normalizePickedPath("~"), path.resolve(home));
	assert.equal(normalizePickedPath("~/books/novel"), path.resolve(path.join(home, "books", "novel")));
	assert.equal(normalizePickedPath('  "~\\books\\novel"  '), path.resolve(path.join(home, "books", "novel")));

	const abs = path.resolve(os.tmpdir(), "yoop-dir");
	assert.equal(normalizePickedPath(`"${abs}"`), abs);
	assert.equal(normalizePickedPath(`'${abs}'`), abs);
});

test("pickDirectoryNative handles win32, darwin, linux fallback, cancel, and error", () => {
	// win32 selected
	let winArgs = null;
	const winOk = pickDirectoryNative({
		platform: "win32",
		title: "选择项目目录",
		execFileSyncImpl: (bin, args) => {
			winArgs = [bin, ...args];
			return "C:\\Users\\demo\\novel\r\n";
		},
	});
	assert.equal(winArgs[0], "powershell.exe");
	assert.ok(winArgs.includes("-STA"));
	assert.equal(winOk.ok, true);
	assert.equal(winOk.path, "C:\\Users\\demo\\novel");

	// win32 cancelled (empty output)
	const winCancel = pickDirectoryNative({
		platform: "win32",
		title: "Pick folder",
		execFileSyncImpl: () => "   \r\n",
	});
	assert.equal(winCancel.ok, false);
	assert.equal(winCancel.cancelled, true);

	// darwin
	const macOk = pickDirectoryNative({
		platform: "darwin",
		title: "Pick folder",
		execFileSyncImpl: (bin) => {
			assert.equal(bin, "osascript");
			return "/Users/demo/novel/\n";
		},
	});
	assert.equal(macOk.ok, true);
	assert.equal(macOk.path, "/Users/demo/novel");

	// linux zenity ENOENT -> fallback to kdialog
	const called = [];
	const linOk = pickDirectoryNative({
		platform: "linux",
		title: "Pick folder",
		execFileSyncImpl: (bin) => {
			called.push(bin);
			if (bin === "zenity") {
				const err = new Error("spawn zenity ENOENT");
				err.code = "ENOENT";
				throw err;
			}
			return "/home/demo/novel\n";
		},
	});
	assert.deepEqual(called, ["zenity", "kdialog"]);
	assert.equal(linOk.ok, true);
	assert.equal(linOk.path, "/home/demo/novel");

	// unexpected error
	const errRes = pickDirectoryNative({
		platform: "win32",
		title: "Pick folder",
		execFileSyncImpl: () => {
			throw new Error("dialog crashed");
		},
	});
	assert.equal(errRes.ok, false);
	assert.equal(errRes.cancelled, false);
	assert.ok(errRes.error.includes("dialog crashed"));
});
