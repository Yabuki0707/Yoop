import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ensureDir, getYoopHome, getYoopPaths } from "./paths.js";
import { syncSeedFiles, type SeedFile } from "./seed.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SEED_IDENTITY_FILE = path.resolve(__dirname, "..", "..", "data", "identity.json");
const SEED_SUBAGENT_IDENTITY_FILE = path.resolve(__dirname, "..", "..", "data", "subagent-identity.json");
const SEED_CRAFT_BASE_FILE = path.resolve(__dirname, "..", "..", "data", "craft-base.json");
const SEED_MAIN_DIR = path.resolve(__dirname, "..", "..", "data", "main");
const SEED_MODULES_DIR = path.resolve(__dirname, "..", "..", "data", "modules");

export const DEFAULT_TASTE_TEMPLATE = `# 个人喜好提示词（全局常驻，跨项目生效）

## 语言与节奏
- （写下你偏好的叙述语域、句长节奏、对白味道）

## 审美与留白
- （写下你喜欢的人物质感、情绪处理与留白程度）

## 个人雷点
- （写下你最讨厌的桥段或口癖）

## 参考样段（1～3 段，学节奏与口气，不抄内容）
- （可粘贴你最喜欢的文风样段）
`;

const initializedHomes = new Set<string>();

function collectJsonSeedDir(srcDir: string, relDir: string, entries: SeedFile[]): void {
	if (!fs.existsSync(srcDir)) return;
	for (const name of fs.readdirSync(srcDir)) {
		if (!name.endsWith(".json")) continue;
		entries.push({ relPath: `${relDir}/${name}`, srcPath: path.join(srcDir, name) });
	}
}

function promptSeedEntries(): SeedFile[] {
	const entries: SeedFile[] = [
		{ relPath: "prompts/identity.json", srcPath: SEED_IDENTITY_FILE },
		{ relPath: "prompts/subagent-identity.json", srcPath: SEED_SUBAGENT_IDENTITY_FILE },
		{ relPath: "prompts/craft-base.json", srcPath: SEED_CRAFT_BASE_FILE },
	];
	collectJsonSeedDir(SEED_MAIN_DIR, "prompts/main", entries);
	collectJsonSeedDir(SEED_MODULES_DIR, "prompts/modules", entries);
	return entries;
}

export function ensureDefaultPromptFiles(): void {
	const home = getYoopHome();
	if (initializedHomes.has(home)) return;
	const paths = getYoopPaths();
	ensureDir(paths.promptsDir);
	syncSeedFiles(promptSeedEntries());
	if (!fs.existsSync(paths.tasteFile)) {
		fs.writeFileSync(paths.tasteFile, DEFAULT_TASTE_TEMPLATE, "utf8");
	}
	initializedHomes.add(home);
}
