import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const ROOT = path.resolve(".");
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
const tsconfig = JSON.parse(fs.readFileSync(path.join(ROOT, "tsconfig.json"), "utf8"));

test("@types/node tracks Node 22 while engines/CI stay on the Node >=22.19 floor", () => {
	const typesRange = pkg.devDependencies["@types/node"];
	assert.match(typesRange, /^\^22(\.|$)/, `@types/node must target Node 22, got ${typesRange}`);
	assert.equal(pkg.engines.node, ">=22.19.0");
});

test("tsconfig enables the four zero-cost strict flags", () => {
	const options = tsconfig.compilerOptions;
	assert.equal(options.noUnusedLocals, true);
	assert.equal(options.noUnusedParameters, true);
	assert.equal(options.noImplicitOverride, true);
	assert.equal(options.noUncheckedSideEffectImports, true);
});

test("build refuses to emit on type errors and verify does not compile twice", () => {
	assert.equal(tsconfig.compilerOptions.noEmitOnError, true);
	assert.ok(pkg.scripts.pretest, "npm test must build first via pretest");
	assert.match(pkg.scripts.pretest, /npm run build|tsc/);
	assert.equal(pkg.scripts.test, "node --test ./test/*.test.mjs");
	assert.ok(!pkg.scripts.verify.includes("typecheck"), `verify must not run typecheck separately: ${pkg.scripts.verify}`);
	assert.match(pkg.scripts.verify, /check:arch/);
	assert.match(pkg.scripts.verify, /npm test/);
});
