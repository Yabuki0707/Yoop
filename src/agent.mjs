import fs from "node:fs";
import path from "node:path";
import { loadPi } from "./pi-bridge.mjs";
import { ensureDir, getPiFallbackAgentDir, getYoopPaths, readJsonSafe } from "./paths.mjs";
import { composeSystemPrompt, resolveEffectiveBanWords, scanTextForBanWords } from "./prompts.mjs";
import { evaluateToolPermission, getActiveToolNamesForTier, resolveToolPath } from "./permissions.mjs";
import { FileFingerprintStore } from "./fingerprint.mjs";
import { createSubagentToolDefinition } from "./subagents.mjs";

export function resolveAuthAndModelsPaths() {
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

export async function createYoopModelRuntime() {
	const pi = await loadPi();
	const { authPath, modelsPath, usingPiFallback, piSettingsPath } = resolveAuthAndModelsPaths();
	const modelRuntime = await pi.ModelRuntime.create({
		authPath,
		modelsPath,
	});
	return { modelRuntime, authPath, modelsPath, usingPiFallback, piSettingsPath };
}

export function pickInitialModel(availableModels, globalSettings, piSettingsPath) {
	if (!availableModels || availableModels.length === 0) return undefined;

	const match = (provider, id) => {
		if (!id) return undefined;
		if (provider) {
			const exact = availableModels.find((m) => m.provider === provider && m.id === id);
			if (exact) return exact;
		}
		return availableModels.find((m) => m.id === id);
	};

	const fromYoop = match(globalSettings.defaultProvider, globalSettings.defaultModel);
	if (fromYoop) return fromYoop;

	const piSettings = readJsonSafe(piSettingsPath, {});
	const fromPi = match(piSettings.defaultProvider, piSettings.defaultModel);
	if (fromPi) return fromPi;

	return availableModels[0];
}

export async function createYoopSession({
	project,
	getPromptState,
	getPermissionState,
	onConfirmWrite,
	subagentManager,
	onFingerprintEvent,
	onBanWordsWarning,
	modelRuntime,
	model,
	thinkingLevel,
}) {
	const pi = await loadPi();
	const paths = getYoopPaths();
	ensureDir(paths.sessionsDir);

	const fingerprintStore = new FileFingerprintStore();
	let sessionRef = null;

	const projectSessionKey = path
		.resolve(project.root)
		.replace(/[:\\/]+/g, "_")
		.replace(/^_+|_+$/g, "")
		.slice(-80);
	const projectSessionDir = ensureDir(path.join(paths.sessionsDir, projectSessionKey));

	const buildCurrentPrompt = () => {
		const ps = getPromptState();
		return composeSystemPrompt({
			mainPromptId: ps.mainPromptId,
			moduleIds: ps.moduleIds,
			moduleOptions: ps.moduleOptions || {},
			defaultCotLanguage: ps.defaultCotLanguage || "zh-CN",
			themeText: ps.themeText,
			projectRoot: project.root,
		});
	};

	const yoopExtensionFactory = (extApi) => {
		extApi.on("before_agent_start", async () => {
			return {
				systemPrompt: buildCurrentPrompt(),
			};
		});

		extApi.on("tool_call", async (event) => {
			const perm = getPermissionState();
			const verdict = evaluateToolPermission({
				toolName: event.toolName,
				input: event.input,
				tier: perm.tier,
				projectRoot: project.root,
				autoAllowBash: perm.autoAllowBash,
			});
			if (verdict.action === "block") {
				return { block: true, reason: verdict.reason };
			}

			// oh-my-pi style file fingerprint / staleness check before write or edit
			const toolName = String(event.toolName || "").toLowerCase();
			if (toolName === "write" || toolName === "edit") {
				const target = resolveToolPath(event.input?.path, project.root);
				if (target) {
					const fpCheck = fingerprintStore.checkBeforeMutation(target, toolName);
					if (!fpCheck.ok) {
						if (typeof onFingerprintEvent === "function") {
							onFingerprintEvent({ type: fpCheck.code, path: target, reason: fpCheck.reason });
						}
						return { block: true, reason: fpCheck.reason };
					}
				}
			}

			// Unified ban-words write guard (reject mode)
			if (toolName === "write" || toolName === "edit") {
				const ps = getPromptState();
				const banEff = resolveEffectiveBanWords(ps.moduleIds, ps.moduleOptions);
				if (banEff.isEnabled && banEff.onWriteAction === "reject") {
					const payloadText = toolName === "write" ? event.input?.content : event.input?.newText;
					const hits = scanTextForBanWords(payloadText, ps.moduleIds, ps.moduleOptions);
					if (hits.length > 0) {
						return {
							block: true,
							reason: `命中禁词，已打回重写：${hits.join("、")}。请避开这些词句后重新提交。`,
						};
					}
				}
			}

			if (verdict.action === "confirm") {
				const approved = await onConfirmWrite({
					toolName: event.toolName,
					input: event.input,
					summary: verdict.summary,
					target: verdict.target,
				});
				if (!approved) {
					return { block: true, reason: `作者拒绝了此次文件修改（${verdict.target}）。` };
				}
			}
			return undefined;
		});

		extApi.on("tool_result", async (event) => {
			if (event.isError) return undefined;
			const toolName = String(event.toolName || "").toLowerCase();
			const target = resolveToolPath(event.input?.path, project.root);
			if (!target) return undefined;
			if (toolName === "read") {
				const entry = fingerprintStore.recordFromDisk(target);
				if (entry && Array.isArray(event.content)) {
					return {
						content: [...event.content, { type: "text", text: `\n[文件指纹: ${entry.tag} · ${entry.lines} 行]` }],
					};
				}
			} else if (toolName === "write" || toolName === "edit") {
				const entry = fingerprintStore.recordFromDisk(target);
				const ps = getPromptState();
				const banEff = resolveEffectiveBanWords(ps.moduleIds, ps.moduleOptions);
				const extra = [];
				if (entry) extra.push(`[文件指纹已更新: ${entry.tag}]`);
				if (banEff.isEnabled && banEff.onWriteAction === "warn") {
					const payloadText = toolName === "write" ? event.input?.content : event.input?.newText;
					const hits = scanTextForBanWords(payloadText, ps.moduleIds, ps.moduleOptions);
					if (hits.length > 0) {
						extra.push(`[禁词提醒: 命中 ${hits.join("、")}]`);
						if (typeof onBanWordsWarning === "function") {
							onBanWordsWarning({ path: target, hits });
						}
					}
				}
				if (extra.length > 0 && Array.isArray(event.content)) {
					return {
						content: [...event.content, { type: "text", text: `\n${extra.join("\n")}` }],
					};
				}
			}
			return undefined;
		});
	};

	const customTools = [];
	if (subagentManager) {
		const subTool = await createSubagentToolDefinition({
			subagentManager,
			project,
			getPromptState,
			getPermissionState,
			onConfirmWrite,
			modelRuntime,
			getModel: () => sessionRef?.model || model,
			getThinkingLevel: () => sessionRef?.thinkingLevel || thinkingLevel || "medium",
			fingerprintStore,
		});
		customTools.push(subTool);
	}

	const loader = new pi.DefaultResourceLoader({
		cwd: project.root,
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
		retry: { enabled: true, maxRetries: 2 },
	});

	const sessionManager = pi.SessionManager.create(project.root, projectSessionDir);

	const registeredTools =
		customTools.length > 0
			? ["read", "ls", "find", "grep", "write", "edit", "bash", "subagent"]
			: ["read", "ls", "find", "grep", "write", "edit", "bash"];
	const { session } = await pi.createAgentSession({
		cwd: project.root,
		agentDir: paths.agentDir,
		modelRuntime,
		model,
		thinkingLevel: thinkingLevel || "medium",
		resourceLoader: loader,
		// Register all base tools (+ subagent) so switching tiers doesn't require rebuilding the session;
		// immediately restrict active tools by permission tier right below.
		tools: registeredTools,
		customTools,
		sessionManager,
		settingsManager,
	});
	sessionRef = session;

	const syncTools = () => {
		const nextPerm = getPermissionState();
		const nextTools = getActiveToolNamesForTier(nextPerm.tier, nextPerm.autoAllowBash);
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
