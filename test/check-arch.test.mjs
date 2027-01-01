import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

const { analyzeSourceFile, analyzeSourceTree, extractImports, findImportCycles, tokenizeTs } = await import(
	"../scripts/arch-rules.mjs"
);

function issuesOf(relPath, code) {
	return analyzeSourceFile(relPath, code).issues;
}

function makeFixture(files) {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-arch-"));
	for (const [rel, content] of Object.entries(files)) {
		const file = path.join(root, rel);
		fs.mkdirSync(path.dirname(file), { recursive: true });
		fs.writeFileSync(file, content, "utf8");
	}
	return root;
}

test("extractImports covers static, type-only, side-effect, export *, dynamic and require forms", () => {
	const code = [
		'import fs from "node:fs";',
		'import type { A } from "./a.js";',
		'import "./side-effect.js";',
		'export * from "./b.js";',
		'export type { C } from "./c.js";',
		'export { d } from "./d.js";',
		'const e = import("./e.js");',
		"const f = import(`./f.js`);",
		'const g = require("./g.js");',
		"const h = import.meta.url;",
	].join("\n");
	const { tokens } = tokenizeTs(code);
	const imports = extractImports(tokens);
	const specs = imports.map((i) => i.specifier);
	assert.deepEqual(specs, [
		"node:fs",
		"./a.js",
		"./side-effect.js",
		"./b.js",
		"./c.js",
		"./d.js",
		"./e.js",
		"./f.js",
		"./g.js",
	]);
	assert.equal(imports.some((i) => i.kind === "dynamic" && i.specifier === "./e.js"), true);
});

test("dynamic import templates with substitutions and bare packages are rejected", () => {
	const templateIssues = issuesOf("src/core/x.ts", "const m = import(`./${name}.js`);\n");
	assert.ok(templateIssues.some((i) => /dynamic import template with substitution/.test(i)), templateIssues.join("\n"));

	const nonLiteral = issuesOf("src/ui/x.ts", "const m = import(pathToFileURL(target).href);\n");
	assert.ok(nonLiteral.some((i) => /dynamic import must use a string literal/.test(i)), nonLiteral.join("\n"));

	const allowedLoader = issuesOf("src/agent/pi-bridge.ts", "const m = await import(pathToFileURL(target).href);\n");
	assert.equal(allowedLoader.some((i) => /dynamic import must use a string literal/.test(i)), false);

	const bare = issuesOf("src/core/x.ts", 'import thing from "@earendil-works/pi-coding-agent";\n');
	assert.ok(bare.some((i) => /unexpected bare package import/.test(i)), bare.join("\n"));

	const builtin = issuesOf("src/core/x.ts", 'import fs from "node:fs";\n');
	assert.equal(builtin.length, 0, builtin.join("\n"));
});

test("any is rejected in all type positions but ignored in strings, comments, and property access", () => {
	const bad = issuesOf(
		"src/core/x.ts",
		["type A = any;", "function f<T = any>() {}", "const b = x as any;", "const c: any = 1;", "let d: any[];", "const e = <any>y;"].join(
			"\n",
		),
	);
	assert.equal(bad.filter((i) => /forbidden explicit 'any'/.test(i)).length, 6, bad.join("\n"));

	const ok = issuesOf(
		"src/core/x.ts",
		['const s = "any";', "// any is just a word here", "const v = obj.any;", "const o = { any: 1 };", "/* type X = any */"].join("\n"),
	);
	assert.equal(ok.length, 0, ok.join("\n"));
});

test("console.* is forbidden outside src/cli.ts, TODO/FIXME markers and empty catches are rejected", () => {
	const uiIssues = issuesOf("src/ui/x.ts", 'console.log("hi");\nconst s = "console.log";\n// console.log\n');
	assert.equal(uiIssues.filter((i) => /forbidden console/.test(i)).length, 1, uiIssues.join("\n"));

	const cliIssues = issuesOf("src/cli.ts", "console.log('ok');\n");
	assert.equal(cliIssues.filter((i) => /forbidden console/.test(i)).length, 0);

	const markers = issuesOf("src/core/x.ts", "// TODO: later\n/* FIXME\n   XXX HACK */\nconst s = 'TODO';\n");
	assert.equal(markers.filter((i) => /forbidden (TODO|FIXME|XXX|HACK)/.test(i)).length, 4, markers.join("\n"));

	const catches = issuesOf(
		"src/core/x.ts",
		["try { a(); } catch {}", "try { b(); } catch (e) {}", "try { c(); } catch { /* ignore */ }", "try { d(); } catch (e) { handle(e); }"].join(
			"\n",
		),
	);
	assert.equal(catches.filter((i) => /empty catch block/.test(i)).length, 2, catches.join("\n"));
});

test("import cycles are detected while acyclic graphs pass", () => {
	const cyclic = new Map([
		["a", ["b"]],
		["b", ["c"]],
		["c", ["a"]],
	]);
	const cycles = findImportCycles(cyclic);
	assert.equal(cycles.length, 1);
	assert.deepEqual(cycles[0], ["a", "b", "c", "a"]);

	const self = findImportCycles(new Map([["a", ["a"]]]));
	assert.deepEqual(self, [["a", "a"]]);

	assert.deepEqual(
		findImportCycles(
			new Map([
				["a", ["b"]],
				["b", ["c"]],
				["c", []],
			]),
		),
		[],
	);
});

test("analyzeSourceTree enforces layers via all import forms, resolves paths, and reports cycles", () => {
	const root = makeFixture({
		"src/core/a.ts": 'import { b } from "../agent/b.js";\nexport const a = 1;\n',
		"src/core/bad.ts": 'export const x = import("../ui/c.js");\n',
		"src/agent/b.ts": 'import { c } from "../ui/c.js";\nexport const b = 2;\n',
		"src/ui/c.ts": 'import { a } from "../core/a.js";\nimport { b } from "../agent/b.js";\nexport const c = a + b;\n',
		"src/cli.ts": 'import { c } from "./ui/c.js";\nexport const d = c;\n',
		"src/core/missing.ts": 'import { z } from "./nope.js";\n',
		"src/core/legacy.mjs": "export {};\n",
	});
	try {
		const { errors, tsFileCount } = analyzeSourceTree(path.join(root, "src"), root);
		assert.equal(tsFileCount, 6);
		assert.ok(errors.some((e) => /Layer violation: src\/core\/a\.ts \(core\) must not import src\/agent\/b\.ts/.test(e)));
		assert.ok(errors.some((e) => /Layer violation: src\/core\/bad\.ts \(core\) must not import src\/ui\/c\.ts/.test(e)));
		assert.ok(errors.some((e) => /Layer violation: src\/agent\/b\.ts \(agent\) must not import src\/ui\/c\.ts/.test(e)));
		assert.ok(errors.some((e) => /unresolved relative import '\.\/nope\.js'/.test(e)));
		assert.ok(errors.some((e) => /Legacy JS file left in src\//.test(e)));
		assert.equal(errors.some((e) => /src\/ui\/c\.ts.*must not import/.test(e)), false, "ui may import core/agent");
		assert.equal(errors.some((e) => /src\/cli\.ts.*must not import/.test(e)), false, "entry may import any layer");
		assert.ok(errors.some((e) => /Import cycle: src\/agent\/b\.ts -> src\/ui\/c\.ts -> src\/core\/a\.ts -> src\/agent\/b\.ts/.test(e)), errors.join("\n"));
	} finally {
		fs.rmSync(root, { recursive: true, force: true });
	}
});

test("analyzeSourceTree rejects >380-line files and layer violation from entry import", () => {
	const root = makeFixture({
		"src/core/big.ts": `${"// line\n".repeat(381)}export const x = 1;\n`,
		"src/core/importer.ts": 'import { d } from "../cli.js";\nexport const e = d;\n',
		"src/cli.ts": "export const d = 1;\n",
	});
	try {
		const { errors } = analyzeSourceTree(path.join(root, "src"), root);
		assert.ok(errors.some((e) => /src\/core\/big\.ts: 383 lines exceeds max 380/.test(e)), errors.join("\n"));
		assert.ok(errors.some((e) => /Layer violation: src\/core\/importer\.ts \(core\) must not import src\/cli\.ts \(entry\)/.test(e)), errors.join("\n"));
	} finally {
		fs.rmSync(root, { recursive: true, force: true });
	}
});
