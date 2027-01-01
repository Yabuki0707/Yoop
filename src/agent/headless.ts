import fs from "node:fs";
import path from "node:path";
import { runHooksForEvent } from "../core/hooks.js";
import { ensureDefaultHookScripts } from "../core/hook-presets.js";
import { loadGlobalSettings } from "../core/paths.js";
import { initYoopProject, isYoopProject, loadProject } from "../core/project.js";
import { ensureDefaultPromptFiles, collectConfigWarnings } from "../core/prompts.js";
import { takeSeedPreservedFiles } from "../core/seed.js";
import { ensureDefaultSkills } from "../core/skills.js";
import type { GlobalSettings, ModelRef, PermissionTier, PromptState, ThinkingLevel } from "../core/types.js";
import type { PiAgentSession } from "./pi-bridge.js";
import { createYoopModelRuntime, createYoopSession, pickInitialModel, type YoopSessionHandle } from "./session.js";
import { SubagentManager } from "./subagents.js";

export interface HeadlessRunOptions {
	projectRoot: string;
	prompt: string;
	sessionFile?: string | null | undefined;
	permissionTier?: PermissionTier | null | undefined;
	modelSpec?: string | null | undefined;
	thinkingLevel?: ThinkingLevel | null | undefined;
	jsonOutput?: boolean | undefined;
}

export interface HeadlessRunResult {
	ok: boolean;
	sessionId: string;
	sessionFile?: string | undefined;
	modelId: string;
	text: string;
	error?: string | undefined;
	warnings?: string[] | undefined;
}

const VALID_TIERS = new Set<PermissionTier>(["readonly", "ask", "auto"]);
const VALID_THINKING = new Set<ThinkingLevel>(["off", "minimal", "low", "medium", "high", "xhigh"]);

export function parsePermissionTierArg(raw: string | null | undefined): PermissionTier | null {
	if (raw === null || raw === undefined) return null;
	const low = raw.trim().toLowerCase() as PermissionTier;
	if (!VALID_TIERS.has(low)) {
		throw new Error(`无效的 --mode 取值：${raw}（可选：readonly | ask | auto）`);
	}
	return low;
}

export function parseThinkingLevelArg(raw: string | null | undefined): ThinkingLevel | null {
	if (raw === null || raw === undefined) return null;
	const low = raw.trim().toLowerCase() as ThinkingLevel;
	if (!VALID_THINKING.has(low)) {
		throw new Error(`无效的 --thinking 取值：${raw}（可选：off | minimal | low | medium | high | xhigh）`);
	}
	return low;
}

export function detectAssistantFailure(session: Pick<PiAgentSession, "messages" | "agent">): string | null {
	const msgs = session.messages ?? session.agent?.state?.messages ?? [];
	for (let i = msgs.length - 1; i >= 0; i--) {
		const msg = msgs[i];
		if (!msg || msg.role !== "assistant") continue;
		if (msg.stopReason === "error") return msg.errorMessage || "模型返回错误";
		if (msg.stopReason === "aborted") return "模型请求已中止";
		return null;
	}
	return null;
}

export function matchModelBySpec(models: readonly ModelRef[], spec: string | null | undefined): ModelRef | undefined {
	if (!spec) return undefined;
	const trimmed = spec.trim();
	if (!trimmed) return undefined;
	const slash = trimmed.indexOf("/");
	if (slash > 0) {
		const provider = trimmed.slice(0, slash);
		const id = trimmed.slice(slash + 1);
		const exact = models.find((m) => m.provider === provider && m.id === id);
		if (exact) return exact;
	}
	return models.find((m) => m.id === trimmed || `${m.provider}/${m.id}` === trimmed);
}

function readProjectPromptState(
	themeFile: string,
	mainPrompt: string | null,
	modules: string[] | null,
	moduleOptions: PromptState["moduleOptions"],
	globalSettings: GlobalSettings,
): PromptState {
	const themeText = fs.existsSync(themeFile) ? fs.readFileSync(themeFile, "utf8") : "";
	return {
		mainPromptId: mainPrompt ?? globalSettings.defaultMainPrompt,
		moduleIds: Array.isArray(modules) ? modules : globalSettings.defaultModules,
		moduleOptions: moduleOptions ?? {},
		defaultCotLanguage: globalSettings.defaultCotLanguage,
		themeText,
		identityArmorBreak: globalSettings.identityArmorBreak ?? false,
		disabledSkills: globalSettings.disabledSkills ?? [],
	};
}

export async function runHeadlessPrompt(options: HeadlessRunOptions): Promise<HeadlessRunResult> {
	const warnings: string[] = [];
	let handle: YoopSessionHandle | null = null;
	let subagentManager: SubagentManager | null = null;
	let tier: PermissionTier | null = null;
	let projectRoot = "";
	let sessionId = "";
	let sessionFile: string | undefined;
	let modelId = "";

	try {
		ensureDefaultPromptFiles();
		ensureDefaultSkills();
		ensureDefaultHookScripts();
		const seedPreserved = takeSeedPreservedFiles();
		const configWarnings = collectConfigWarnings();

		const globalSettings = loadGlobalSettings();
		const targetRoot = path.resolve(options.projectRoot);
		if (!isYoopProject(targetRoot)) {
			initYoopProject(targetRoot);
		}
		const project = loadProject(targetRoot);
		if (!project) {
			return { ok: false, sessionId: "", modelId: "", text: "", error: `无法加载项目：${targetRoot}` };
		}
		projectRoot = project.root;

		const rt = await createYoopModelRuntime();
		warnings.push(...rt.warnings, ...configWarnings);
		if (seedPreserved.length > 0) {
			warnings.push(`内置内容已升级；以下文件保留你的修改未覆盖：${seedPreserved.join("、")}`);
		}
		const available = await rt.modelRuntime.getAvailable();
		const model =
			matchModelBySpec(available, options.modelSpec) ?? pickInitialModel(available, globalSettings);
		if (!model) {
			return {
				ok: false,
				sessionId: "",
				modelId: "",
				text: "",
				error: options.modelSpec ? `未找到指定模型：${options.modelSpec}` : "未检测到可用模型，请先配置厂商/模型",
				...(warnings.length > 0 ? { warnings } : {}),
			};
		}
		modelId = `${model.provider}/${model.id}`;

		const resolvedTier: PermissionTier = options.permissionTier ?? globalSettings.defaultPermission;
		tier = resolvedTier;
		const thinkingLevel: ThinkingLevel = options.thinkingLevel ?? globalSettings.defaultThinkingLevel;
		subagentManager = new SubagentManager();

		handle = await createYoopSession({
			project,
			sessionFile: options.sessionFile ?? undefined,
			getPromptState: () =>
				readProjectPromptState(
					project.themeFile,
					project.config.mainPrompt,
					project.config.modules,
					project.config.moduleOptions ?? {},
					globalSettings,
				),
			getPermissionState: () => ({ tier: resolvedTier }),
			onConfirmWrite: async () => false,
			subagentManager,
			modelRuntime: rt.modelRuntime,
			model,
			thinkingLevel,
		});
		sessionId = handle.sessionId;
		sessionFile = handle.session.sessionFile;

		runHooksForEvent(
			{ event: "session_start", projectRoot: project.root, sessionId: handle.sessionId },
			{ permissionTier: resolvedTier },
		);

		await handle.session.prompt(options.prompt);
		runHooksForEvent(
			{ event: "turn_end", projectRoot: project.root, sessionId: handle.sessionId },
			{ permissionTier: resolvedTier },
		);
		const failure = detectAssistantFailure(handle.session);
		if (failure) {
			return {
				ok: false,
				sessionId,
				sessionFile,
				modelId,
				text: "",
				error: failure,
				...(warnings.length > 0 ? { warnings } : {}),
			};
		}
		const text = handle.session.getLastAssistantText() || "";
		return {
			ok: true,
			sessionId,
			sessionFile,
			modelId,
			text,
			...(warnings.length > 0 ? { warnings } : {}),
		};
	} catch (err) {
		return {
			ok: false,
			sessionId,
			sessionFile,
			modelId,
			text: "",
			error: err instanceof Error ? err.message : String(err),
			...(warnings.length > 0 ? { warnings } : {}),
		};
	} finally {
		if (handle && tier !== null) {
			runHooksForEvent(
				{ event: "session_end", projectRoot, sessionId: handle.sessionId },
				{ permissionTier: tier },
			);
		}
		subagentManager?.abortAll();
		if (handle) {
			try {
				handle.session.dispose();
			} catch {
				// ignore
			}
		}
	}
}
