import fs from "node:fs";
import path from "node:path";

export const TYPE_ONLY_SRC_MODULES = new Set([
	"src/agent/pi-tui-types.ts",
	"src/agent/pi-types.ts",
	"src/core/provider-types.ts",
	"src/core/types.ts",
	"src/ui/menus/types.ts",
]);

const RUNTIME_EXPORT_RE = /^\s*export\s+(?:default\b|(?:const|let|var|function|class|enum)\b|\{[^}]*\}\s+from\b)/m;

export function collectTestText(testDir) {
	if (!fs.existsSync(testDir)) return "";
	return fs
		.readdirSync(testDir)
		.filter((name) => name.endsWith(".test.mjs"))
		.sort()
		.map((name) => fs.readFileSync(path.join(testDir, name), "utf8"))
		.join("\n");
}

export function findCoverageIssues(tsFiles, rootDir, testText) {
	const issues = [];
	for (const file of tsFiles) {
		const rel = path.relative(rootDir, file).replace(/\\/g, "/");
		const source = fs.readFileSync(file, "utf8");
		if (TYPE_ONLY_SRC_MODULES.has(rel)) {
			if (RUNTIME_EXPORT_RE.test(source)) {
				issues.push(`${rel}: type-only allowlist entry exports runtime code`);
			}
			continue;
		}
		const base = rel.replace(/^src\//, "").replace(/\.ts$/, "");
		if (!testText.includes(`../dist/${base}.js`)) {
			issues.push(`${rel}: zero direct test coverage (no test imports ../dist/${base}.js)`);
		}
	}
	return issues.sort();
}
