import fs from "node:fs";
import path from "node:path";
import { loadPi, type PiAgentSession, type PiCustomTool, type PiModelRuntime } from "./pi-bridge.js";
import { ASK_TOOL_NAMES, type AskUiHandler } from "../core/ask-schema.js";
import { ensureDir, getPiFallbackAgentDir, getYoopPaths, readJsonSafe } from "../core/paths.js";
import { composeSystemPrompt } from "../core/prompts.js";
import { getActiveToolNamesForTier } from "../core/permissions.js";
import { loadConfiguredProviders } from "../core/providers.js";
import { FileFingerprintStore } from "../core/fingerprint.js";
import { createAskSuiteToolDefinitions } from "./ask-tools.js";
import { applyConfiguredProvidersToRuntime } from "./provider-runtime.js";
import type { SubagentManager } from "./subagents.js";
import { createSubagentToolDefinition } from "./subagent-tool.js";
import {
	createYoopToolGuardExtension,
	type BanWordsWarningEvent,
	type ConfirmWriteRequest,
	type FingerprintGuardEvent,
} from "./tool-guard.js";
import type { GlobalSettings, LoadedProject, ModelRef, PermissionState, PromptState, ThinkingLevel } from "../core/types.js";

export interface AuthAndModelsPaths {
	authPath: string;
	modelsPath: string;
	usingPiFallback: boolean;
	piSettingsPath: string;
}

export function resolveAuthAndModelsPaths(): AuthAndModelsPaths {
	const yoopPaths = getYoopPaths();
	const piDir = getPiFallbackAgentDir();
	ensureDir(yoopPaths.agentDir);

	const yoopAuth = path.join(yoopPaths.agentDir, "auth.json");
	const yoopModels = path.join(yoopPaths.agentDir, "models.json");
	const piAuth = path.join(piDir, "auth.json");
	const piModels = path.join(piDir, "models.json");

	return {
		authPath: fs.existsSync(yoopAuth) ? yoopAuth : piAuth,
		modelsPath: fs.existsSync(yoopModels) ? yoopModels : piModels,
		usingPiFallback: !fs.existsSync(yoopModels) && fs.existsSync(piModels),
		piSettingsPath: path.join(piDir, "settings.json"),
	};
}

export interface YoopModelRuntimeResult extends AuthAndModelsPaths {
	modelRuntime: PiModelRuntime;
}

export async function createYoopModelRuntime(): Promise<YoopModelRuntimeResult> {
	const pi = await loadPi();
	const paths = resolveAuthAndModelsPaths();
	const modelRuntime = await pi.ModelRuntime.create({
		authPath: paths.authPath,
		modelsPath: paths.modelsPath,
	});
	await applyConfiguredProvidersToRuntime(modelRuntime, loadConfiguredProviders());
	return { modelRuntime, ...paths };
}

export function pickInitialModel(
	availableModels: readonly ModelRef[] | null | undefined,
	globalSettings: GlobalSettings,
	piSettingsPath: string | null,
): ModelRef | undefined {
	if (!availableModels || availableModels.length === 0) return undefined;

	const match = (provider: string | undefined, id: string | undefined): ModelRef | undefined => {
		if (!id) return undefined;
		if (provider) {
			const exact = availableModels.find((m) => m.provider === provider && m.id === id);
			if (exact) return exact;
		}
		return availableModels.find((m) => m.id === id);
	};

	const fromYoop = match(globalSettings.defaultProvider, globalSettings.defaultModel);
	if (fromYoop) return fromYoop;

	if (piSettingsPath) {
		const piSettings = readJsonSafe<{ defaultProvider?: string; defaultModel?: string }>(piSettingsPath, {});
		const fromPi = match(piSettings.defaultProvider, piSettings.defaultModel);
		if (fromPi) return fromPi;
	}

	return availableModels[0];
}

export interface CreateYoopSessionOptions {
	project: LoadedProject;
	getPromptState: () => PromptState;
	getPermissionState: () => PermissionState;
	onConfirmWrite: (req: ConfirmWriteRequest) => Promise<boolean>;
	subagentManager?: SubagentManager | undefined;
	askUiHandler?: AskUiHandler | undefined;
	onFingerprintEvent?: ((ev: FingerprintGuardEvent) => void) | undefined;
	onBanWordsWarning?: ((ev: BanWordsWarningEvent) => void) | undefined;
	modelRuntime: PiModelRuntime;
	model: ModelRef | undefined;
	resolveSubagentModel?: ((requestedModel?: string) => { model: ModelRef | undefined; warning?: string | undefined }) | undefined;
	thinkingLevel: ThinkingLevel;
	sessionFile?: string | undefined;
}

export interface YoopSessionHandle {
	session: PiAgentSession;
	sessionDir: string;
	fingerprintStore: FileFingerprintStore;
	syncTools: () => void;
	getComposedPrompt: () => string;
}

export async function createYoopSession(options: CreateYoopSessionOptions): Promise<YoopSessionHandle> {
	const pi = await loadPi();
	const paths = getYoopPaths();
	ensureDir(paths.sessionsDir);

	const fingerprintStore = new FileFingerprintStore();
	let sessionRef: PiAgentSession | null = null;

	const projectSessionKey = path
		.resolve(options.project.root)
		.replace(/[:\\/]+/g, "_")
		.replace(/^_+|_+$/g, "")
		.slice(-80);
	const projectSessionDir = ensureDir(path.join(paths.sessionsDir, projectSessionKey));

	const buildCurrentPrompt = (): string => {
		const ps = options.getPromptState();
		return composeSystemPrompt({
			mainPromptId: ps.mainPromptId,
			moduleIds: ps.moduleIds,
			moduleOptions: ps.moduleOptions,
			defaultCotLanguage: ps.defaultCotLanguage,
			themeText: ps.themeText,
			projectRoot: options.project.root,
			disabledSkills: ps.disabledSkills,
		});
	};

	const yoopExtensionFactory = createYoopToolGuardExtension({
		projectRoot: options.project.root,
		buildSystemPrompt: buildCurrentPrompt,
		getPermissionState: options.getPermissionState,
		getPromptState: options.getPromptState,
		fingerprintStore,
		onConfirmWrite: options.onConfirmWrite,
		onFingerprintEvent: options.onFingerprintEvent,
		onBanWordsWarning: options.onBanWordsWarning,
	});

	const customTools: Array<PiCustomTool<never>> = [];
	if (options.subagentManager) {
		const subTool = await createSubagentToolDefinition({
			subagentManager: options.subagentManager,
			project: options.project,
			getPromptState: options.getPromptState,
			getPermissionState: options.getPermissionState,
			onConfirmWrite: options.onConfirmWrite,
			modelRuntime: options.modelRuntime,
			getModel: () => sessionRef?.model ?? options.model,
			resolveModel: options.resolveSubagentModel,
			getThinkingLevel: () => sessionRef?.thinkingLevel ?? options.thinkingLevel,
			fingerprintStore,
		});
		customTools.push(subTool as PiCustomTool<never>);
	}
	if (options.askUiHandler) {
		const askTools = await createAskSuiteToolDefinitions(options.askUiHandler);
		for (const tool of askTools) customTools.push(tool as PiCustomTool<never>);
	}

	const loader = new pi.DefaultResourceLoader({
		cwd: options.project.root,
		agentDir: paths.agentDir,
		noExtensions: true,
		noSkills: true,
		noPromptTemplates: true,
		noThemes: true,
		extensionFactories: [yoopExtensionFactory],
		systemPromptOverride: () => buildCurrentPrompt(),
		appendSystemPromptOverride: () => [],
	});
	await loader.reload();

	const settingsManager = pi.SettingsManager.inMemory({
		compaction: { enabled: true },
		retry: { enabled: true, maxRetries: 3 },
	});

	const sessionManager = options.sessionFile
		? pi.SessionManager.open(options.sessionFile, projectSessionDir)
		: pi.SessionManager.create(options.project.root, projectSessionDir);

	const registeredTools = ["read", "ls", "find", "grep", "write", "edit", "bash"];
	if (options.subagentManager) registeredTools.push("subagent");
	if (options.askUiHandler) registeredTools.push(...ASK_TOOL_NAMES);
	const { session } = await pi.createAgentSession({
		cwd: options.project.root,
		agentDir: paths.agentDir,
		modelRuntime: options.modelRuntime,
		model: options.model,
		thinkingLevel: options.thinkingLevel,
		resourceLoader: loader,
		tools: registeredTools,
		customTools,
		sessionManager,
		settingsManager,
	});
	sessionRef = session;

	const syncTools = (): void => {
		const nextPerm = options.getPermissionState();
		const nextTools = getActiveToolNamesForTier(nextPerm.tier, Boolean(options.askUiHandler));
		session.setActiveToolsByName(nextTools);
	};
	syncTools();

	return {
		session,
		sessionDir: projectSessionDir,
		fingerprintStore,
		syncTools,
		getComposedPrompt: buildCurrentPrompt,
	};
}
