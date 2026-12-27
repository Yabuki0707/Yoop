import fs from "node:fs";
import path from "node:path";
import { runHooksForEvent } from "../core/hooks.js";
import { loadGlobalSettings } from "../core/paths.js";
import { initYoopProject, isYoopProject, loadProject } from "../core/project.js";
import { ensureDefaultPromptFiles } from "../core/prompts.js";
import { ensureDefaultSkills } from "../core/skills.js";
import type { GlobalSettings, ModelRef, PermissionTier, PromptState, ThinkingLevel } from "../core/types.js";
import { createYoopModelRuntime, createYoopSession, pickInitialModel } from "./session.js";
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
}

const VALID_TIERS = new Set<PermissionTier>(["readonly", "ask", "auto"]);
const VALID_THINKING = new Set<ThinkingLevel>(["off", "minimal", "low", "medium", "high", "xhigh"]);

export function parsePermissionTierArg(raw: string | null | undefined): PermissionTier | null {
	if (!raw) return null;
	const low = raw.trim().toLowerCase() as PermissionTier;
	return VALID_TIERS.has(low) ? low : null;
}

export function parseThinkingLevelArg(raw: string | null | undefined): ThinkingLevel | null {
	if (!raw) return null;
	const low = raw.trim().toLowerCase() as ThinkingLevel;
	return VALID_THINKING.has(low) ? low : null;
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
	projectRoot: string,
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
	ensureDefaultPromptFiles();
	ensureDefaultSkills();

	const globalSettings = loadGlobalSettings();
	const targetRoot = path.resolve(options.projectRoot);
	if (!isYoopProject(targetRoot)) {
		initYoopProject(targetRoot, { permission: options.permissionTier ?? globalSettings.defaultPermission });
	}
	const project = loadProject(targetRoot);
	if (!project) {
		return { ok: false, sessionId: "", modelId: "", text: "", error: `无法加载项目：${targetRoot}` };
	}

	const rt = await createYoopModelRuntime();
	const available = await rt.modelRuntime.getAvailable();
	const model =
		matchModelBySpec(available, options.modelSpec) ??
		pickInitialModel(available, globalSettings, rt.piSettingsPath);
	if (!model) {
		return {
			ok: false,
			sessionId: "",
			modelId: "",
			text: "",
			error: options.modelSpec ? `未找到指定模型：${options.modelSpec}` : "未检测到可用模型，请先配置厂商/模型",
		};
	}

	const tier: PermissionTier = options.permissionTier ?? project.config.permission ?? globalSettings.defaultPermission;
	const thinkingLevel: ThinkingLevel = options.thinkingLevel ?? globalSettings.defaultThinkingLevel;
	const subagentManager = new SubagentManager();

	const handle = await createYoopSession({
		project,
		sessionFile: options.sessionFile ?? undefined,
		getPromptState: () =>
			readProjectPromptState(
				project.root,
				project.themeFile,
				project.config.mainPrompt,
				project.config.modules,
				project.config.moduleOptions ?? {},
				globalSettings,
			),
		getPermissionState: () => ({ tier }),
		onConfirmWrite: async () => false,
		subagentManager,
		modelRuntime: rt.modelRuntime,
		model,
		thinkingLevel,
	});

	runHooksForEvent(
		{ event: "session_start", projectRoot: project.root, sessionId: handle.sessionId },
		{ permissionTier: tier },
	);

	try {
		await handle.session.prompt(options.prompt);
		const text = handle.session.getLastAssistantText() || "";
		runHooksForEvent(
			{ event: "turn_end", projectRoot: project.root, sessionId: handle.sessionId },
			{ permissionTier: tier },
		);
		return {
			ok: true,
			sessionId: handle.sessionId,
			sessionFile: handle.session.sessionFile,
			modelId: `${model.provider}/${model.id}`,
			text,
		};
	} catch (err) {
		return {
			ok: false,
			sessionId: handle.sessionId,
			sessionFile: handle.session.sessionFile,
			modelId: `${model.provider}/${model.id}`,
			text: "",
			error: err instanceof Error ? err.message : String(err),
		};
	} finally {
		runHooksForEvent(
			{ event: "session_end", projectRoot: project.root, sessionId: handle.sessionId },
			{ permissionTier: tier },
		);
		subagentManager.abortAll();
		try {
			handle.session.dispose();
		} catch {
			// ignore
		}
	}
}
