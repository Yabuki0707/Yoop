import fs from "node:fs";
import path from "node:path";
import { validateHooksJsonText } from "./hooks-store.js";
import { getYoopPaths } from "./paths.js";

function warnJsonFile(filePath: string): string | null {
	if (!fs.existsSync(filePath)) return null;
	try {
		JSON.parse(fs.readFileSync(filePath, "utf8"));
		return null;
	} catch (err) {
		return `配置损坏，已忽略 ${filePath}：${err instanceof Error ? err.message : String(err)}`;
	}
}

export function collectConfigWarnings(): string[] {
	const paths = getYoopPaths();
	const jsonFiles = [
		paths.identityPromptFile,
		paths.subagentIdentityPromptFile,
		paths.craftBasePromptFile,
	];
	for (const dir of [paths.mainPromptsDir, paths.modulesDir]) {
		if (!fs.existsSync(dir)) continue;
		for (const name of fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) {
			jsonFiles.push(path.join(dir, name));
		}
	}
	const warnings: string[] = [];
	for (const file of jsonFiles) {
		const warning = warnJsonFile(file);
		if (warning) warnings.push(warning);
	}
	if (fs.existsSync(paths.hooksFile)) {
		try {
			validateHooksJsonText(fs.readFileSync(paths.hooksFile, "utf8"));
		} catch (err) {
			warnings.push(
				`配置损坏，已忽略 ${paths.hooksFile}：${err instanceof Error ? err.message : String(err)}`,
			);
		}
	}
	return warnings;
}
