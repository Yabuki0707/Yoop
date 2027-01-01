import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { HookEventName, HookRule } from "./hooks.js";
import { ensureDir, getYoopHome, getYoopPaths } from "./paths.js";
import { syncSeedFiles, type SeedFile } from "./seed.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SEED_HOOK_SCRIPTS_DIR = path.resolve(__dirname, "..", "..", "data", "hook-scripts");

export interface HookPreset {
	id: string;
	name: string;
	description: string;
	audience: "ai" | "user";
	event: HookEventName;
	matcher: string;
	scriptFile: string;
	extraArgs?: string | undefined;
	timeoutMs: number;
}

export const HOOK_PRESETS: readonly HookPreset[] = [
	{
		id: "post-write-stats-prompt",
		name: "写后正文汇报字数与节奏",
		description: "提醒 AI：若刚写入的是正文，调用 text_stats 上报净字数与段长节奏",
		audience: "ai",
		event: "post_write",
		matcher: "*.md|*.txt",
		scriptFile: "post-write-stats-prompt.mjs",
		timeoutMs: 5_000,
	},
	{
		id: "post-write-punctuation-check",
		name: "中文标点硬伤轻体检",
		description: "提醒 AI：扫描未闭合引号/括号与连续重复标点，无硬伤静默",
		audience: "ai",
		event: "post_write",
		matcher: "*.md|*.txt",
		scriptFile: "post-write-punctuation-check.mjs",
		timeoutMs: 5_000,
	},
	{
		id: "turn-end-git-reminder",
		name: "Git 过量未提交改动提醒",
		description: "仅提醒用户：改动达阈值（默认 ≥3 文件或 ≥80 行）时提示整理 commit",
		audience: "user",
		event: "turn_end",
		matcher: "*",
		scriptFile: "turn-end-git-reminder.mjs",
		extraArgs: "--min-files 3 --min-lines 80",
		timeoutMs: 8_000,
	},
	{
		id: "turn-end-notify",
		name: "写作完成提示音 / 桌面通知",
		description: "仅提醒用户：本轮写作结束后响铃并弹系统通知",
		audience: "user",
		event: "turn_end",
		matcher: "*",
		scriptFile: "turn-end-notify.mjs",
		timeoutMs: 5_000,
	},
];

const initializedHomes = new Set<string>();

export function ensureDefaultHookScripts(): string {
	const dstDir = getYoopPaths().hookScriptsDir;
	const home = getYoopHome();
	if (initializedHomes.has(home)) return dstDir;
	ensureDir(dstDir);
	const entries: SeedFile[] = [];
	if (fs.existsSync(SEED_HOOK_SCRIPTS_DIR)) {
		for (const entry of fs.readdirSync(SEED_HOOK_SCRIPTS_DIR, { withFileTypes: true })) {
			if (!entry.isFile() || !entry.name.endsWith(".mjs")) continue;
			entries.push({
				relPath: `hook-scripts/${entry.name}`,
				srcPath: path.join(SEED_HOOK_SCRIPTS_DIR, entry.name),
			});
		}
	}
	syncSeedFiles(entries);
	initializedHomes.add(home);
	return dstDir;
}

export function getPresetScriptPath(preset: HookPreset): string {
	const dir = ensureDefaultHookScripts();
	return path.join(dir, preset.scriptFile);
}

export function buildHookRuleFromPreset(presetId: string): HookRule {
	const preset = HOOK_PRESETS.find((p) => p.id === presetId);
	if (!preset) throw new Error(`未知预置 Hook：${presetId}`);
	const scriptPath = getPresetScriptPath(preset);
	const argsPart = preset.extraArgs ? ` ${preset.extraArgs}` : "";
	return {
		id: preset.id,
		name: preset.name,
		description: preset.description,
		event: preset.event,
		matcher: preset.matcher,
		command: `node "${scriptPath}"${argsPart}`,
		timeoutMs: preset.timeoutMs,
		enabled: true,
	};
}

export function findPresetForRule(rule: HookRule): HookPreset | undefined {
	if (rule.id) {
		const byId = HOOK_PRESETS.find((p) => p.id === rule.id);
		if (byId) return byId;
	}
	return HOOK_PRESETS.find((p) => rule.command.includes(p.scriptFile));
}
