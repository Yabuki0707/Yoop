import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const { TYPE_ONLY_SRC_MODULES, collectTestText, findCoverageIssues } = await import("../scripts/coverage-rules.mjs");
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function walkTs(dir) {
	const out = [];
	if (!fs.existsSync(dir)) return out;
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		const full = path.join(dir, entry.name);
		if (entry.isDirectory()) out.push(...walkTs(full));
		else if (entry.name.endsWith(".ts")) out.push(full);
	}
	return out;
}

test("missing direct test imports are reported while type-only modules stay exempt", () => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-cov-"));
	try {
		const files = {
			"src/core/a.ts": "export const a = 1;\n",
			"src/core/b.ts": "export function b() {}\n",
			"src/core/types.ts": "export interface X { value: string }\n",
			"src/ui/runtime.ts": "export const u = 2;\n",
		};
		for (const [rel, content] of Object.entries(files)) {
			const full = path.join(root, rel);
			fs.mkdirSync(path.dirname(full), { recursive: true });
			fs.writeFileSync(full, content, "utf8");
		}
		const testText = 'await import("../dist/core/a.js");\nawait import("../dist/ui/runtime.js");\n';
		const issues = findCoverageIssues(walkTs(path.join(root, "src")), root, testText);
		assert.deepEqual(issues, ["src/core/b.ts: zero direct test coverage (no test imports ../dist/core/b.js)"]);

		fs.writeFileSync(path.join(root, "src", "core", "types.ts"), "export const leaked = 1;\n", "utf8");
		const runtimeInTypeOnly = findCoverageIssues(walkTs(path.join(root, "src")), root, testText);
		assert.ok(runtimeInTypeOnly.includes("src/core/types.ts: type-only allowlist entry exports runtime code"));
	} finally {
		fs.rmSync(root, { recursive: true, force: true });
	}
});

test("every runtime src module has a direct test import in this repository", () => {
	const testText = collectTestText(path.join(ROOT, "test"));
	const issues = findCoverageIssues(walkTs(path.join(ROOT, "src")), ROOT, testText);
	assert.deepEqual(issues, [], `zero-test modules found:\n${issues.join("\n")}`);
	for (const rel of TYPE_ONLY_SRC_MODULES) {
		assert.ok(fs.existsSync(path.join(ROOT, rel)), `stale type-only allowlist entry: ${rel}`);
	}
});
