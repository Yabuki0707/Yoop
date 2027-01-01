import fs from "node:fs";
import path from "node:path";
import type { PiAgentSession, PiContainer, PiEditor, PiModelRuntime, PiTuiAltScreen, PiTuiModule } from "../agent/pi-bridge.js";
import { retryLastTurn } from "../agent/retry.js";
import { extractTranscriptMessages } from "../agent/session-history.js";
import { createYoopSession, type YoopSessionHandle } from "../agent/session.js";
import type { SubagentManager } from "../agent/subagents.js";
import { buildCompactInstructions, formatCompactionFailure } from "../core/compaction.js";
import type { TranslateFn } from "../core/i18n.js";
import { resolveFallbackModel, resolveSubagentModel } from "../core/model-slots.js";
import type { GlobalSettings, LanguageCode, LoadedProject, ModelRef, PermissionState, PromptState } from "../core/types.js";
import { createYoopAskUiHandler } from "./ask/runner.js";
import { copyTextToClipboard } from "./clipboard.js";
import { replayTranscriptEntries } from "./layout.js";
import type { OverlayManager } from "./overlays.js";
import { agentPromptBg, c } from "./theme.js";
import type { ThinkingBlockController } from "./thinking-block.js";
import type { ToolCardController } from "./tool-cards.js";

export type NoticeFn = (msg: string, level?: "info" | "ok" | "warn" | "err") => void;

export interface RetryActionParams {
	session: PiAgentSession;
	useFallback: boolean;
	availableModels: readonly ModelRef[];
	globalSettings: GlobalSettings;
	t: TranslateFn;
	setStatusText: (text: string) => void;
	appendNotice: NoticeFn;
	runBusy: (task: () => Promise<void>) => Promise<void>;
}

export async function executeRetryAction(params: RetryActionParams): Promise<void> {
	let fallbackModel: ModelRef | undefined;
	if (params.useFallback) {
		fallbackModel = resolveFallbackModel(params.availableModels, params.globalSettings);
		if (!fallbackModel) {
			params.appendNotice(params.t("noFallbackModel"), "warn");
			return;
		}
		params.setStatusText(params.t("fallbackRelayStatus", { model: fallbackModel.id }));
	} else {
		params.setStatusText(params.t("retryingStatus"));
	}

	await params.runBusy(async () => {
		const res = await retryLastTurn(params.session, { fallbackModel });
		if (!res.ok) {
			params.appendNotice(res.reason ?? params.t("noRetryableRequest"), "warn");
		} else if (res.usedFallback && fallbackModel) {
			params.appendNotice(params.t("fallbackCompletedNotice", { model: fallbackModel.id }), "ok");
		}
	});
}

export interface CompactActionParams {
	session: PiAgentSession;
	extra: string;
	t: TranslateFn;
	setStatusText: (text: string) => void;
	appendNotice: NoticeFn;
	runBusy: (task: () => Promise<void>) => Promise<void>;
}

export async function executeCompactAction(params: CompactActionParams): Promise<void> {
	const compact = params.session.compact;
	if (!compact) {
		params.appendNotice(params.t("compactUnsupported"), "warn");
		return;
	}
	params.setStatusText(params.t("compactingStatus"));
	await params.runBusy(async () => {
		try {
			const res = await compact.call(params.session, buildCompactInstructions(params.extra));
			const preview = res.summary.replace(/\s+/g, " ").trim().slice(0, 90);
			params.appendNotice(params.t("compactedNotice", { tokens: res.tokensBefore, preview }), "ok");
		} catch (err) {
			const formatted = formatCompactionFailure(err instanceof Error ? err.message : String(err));
			params.appendNotice(formatted.message, formatted.level);
		}
	});
}

export function replaySessionAfterBranch(params: {
	tuiLib: PiTuiModule;
	tui: PiTuiAltScreen;
	transcript: PiContainer;
	toolCards: ToolCardController | null;
	thinkingBlocks?: ThinkingBlockController | null;
	editor: PiEditor | null;
	session: PiAgentSession | undefined;
	editorText?: string | undefined;
}): void {
	params.transcript.clear();
	params.toolCards?.clear();
	params.thinkingBlocks?.clear();
	const entries = extractTranscriptMessages(params.session?.messages);
	replayTranscriptEntries(params.tuiLib, params.tui, params.transcript, entries, params.thinkingBlocks);
	if (params.editorText) params.editor?.setText(params.editorText);
}

export function showAndCopyAgentPrompt(
	tuiLib: PiTuiModule,
	tui: PiTuiAltScreen,
	transcript: PiContainer,
	content: string,
	t: TranslateFn,
	appendNotice: NoticeFn,
): void {
	const copied = copyTextToClipboard(content);
	const statusTag = copied ? c.ok(t("copied")) : c.warn(t("notCopied"));
	const headerLabel = `${t("agentPromptTitle")} · ${statusTag} ${c.subtle(t("agentPromptCopyHint"))}`;

	const headerBar = {
		invalidate() {},
		render(width: number): string[] {
			const w = Math.max(24, width);
			const prefixPlain = `┌─ ${t("agentPromptTitle")} · ${copied ? t("copied") : t("notCopied")} ${t("agentPromptCopyHint")} `;
			const dashCount = Math.max(1, w - tuiLib.visibleWidth(prefixPlain));
			return [agentPromptBg(`${c.accentBold("┌─ ")}${c.accentBold(headerLabel)} ${c.accent("─".repeat(dashCount))}`)];
		},
	};
	const footerBar = {
		invalidate() {},
		render(width: number): string[] {
			const w = Math.max(24, width);
			return [agentPromptBg(c.accent(`└${"─".repeat(Math.max(1, w - 1))}`))];
		},
	};

	const bodyBox = new tuiLib.Box(2, 1, agentPromptBg);
	bodyBox.addChild(new tuiLib.Text(c.userText(content), 0, 0));

	transcript.addChild(new tuiLib.Spacer(1));
	transcript.addChild(headerBar);
	transcript.addChild(bodyBox);
	transcript.addChild(footerBar);
	if (!copied) {
		appendNotice(t("clipboardFailedNotice"), "warn");
	}
	tui.requestRender();
}

export interface StopActiveSessionWorkParams {
	activeTaskAbort: AbortController | null;
	session: PiAgentSession | null;
	subagentManager: SubagentManager;
	activeTask: Promise<void> | null;
}

export async function stopActiveSessionWork(params: StopActiveSessionWorkParams): Promise<void> {
	params.activeTaskAbort?.abort();
	params.subagentManager.abortAll();
	if (params.session) {
		params.session.abortRetry?.();
		await params.session.abort();
	}
	if (params.activeTask) await params.activeTask;
	await params.subagentManager.abortAllAndWait();
}

export interface OpenConfiguredSessionParams {
	project: LoadedProject;
	sessionFile?: string | undefined;
	modelRuntime: PiModelRuntime;
	model: ModelRef | undefined;
	getAvailableModels: () => readonly ModelRef[];
	globalSettings: GlobalSettings;
	subagentManager: SubagentManager;
	overlays: OverlayManager;
	tuiLib: PiTuiModule | null;
	tui: PiTuiAltScreen | null;
	getLang: () => LanguageCode;
	t: TranslateFn;
	getPromptState: () => PromptState;
	getPermissionState: () => PermissionState;
	getCurrentMainModel: () => ModelRef | undefined;
	appendNotice: NoticeFn;
}

export function readEffectivePromptState(
	project: LoadedProject | null,
	globalSettings: GlobalSettings,
): PromptState {
	const mainPromptId = project?.config.mainPrompt ?? globalSettings.defaultMainPrompt;
	const moduleIds = Array.isArray(project?.config.modules)
		? project.config.modules
		: globalSettings.defaultModules;
	const moduleOptions = project?.config.moduleOptions ?? {};
	const themeText =
		project?.themeFile && fs.existsSync(project.themeFile)
			? fs.readFileSync(project.themeFile, "utf8")
			: "";
	return {
		mainPromptId,
		moduleIds,
		moduleOptions,
		defaultCotLanguage: globalSettings.defaultCotLanguage,
		themeText,
		identityArmorBreak: globalSettings.identityArmorBreak ?? false,
		disabledSkills: globalSettings.disabledSkills ?? [],
	};
}

export async function openConfiguredYoopSession(params: OpenConfiguredSessionParams): Promise<YoopSessionHandle> {
	const askUiHandler = params.tuiLib && params.tui
		? createYoopAskUiHandler(params.overlays, params.tuiLib, params.tui, params.getLang)
		: undefined;
	return await createYoopSession({
		project: params.project,
		sessionFile: params.sessionFile,
		getPromptState: params.getPromptState,
		getPermissionState: params.getPermissionState,
			onConfirmWrite: async ({ toolName, summary, diffPreview }) => {
				const low = toolName.toLowerCase();
				const title = low === "bash" ? params.t("allowExec") : low === "send_message" ? params.t("allowSend") : params.t("allowEdit");
				return await params.overlays.confirmDialog(title, summary, diffPreview);
			},
			subagentManager: params.subagentManager,
			askUiHandler,
			onFingerprintEvent: ({ type, path: filePath }) => {
				const label = type === "STALE" ? params.t("staleWarn") : params.t("unreadWarn");
				params.appendNotice(
					params.t("fingerprintNotice", { label, file: path.basename(filePath), hint: params.t("rereadHint") }),
					"warn",
				);
			},
			onBanWordsWarning: ({ path: filePath, hits }) => {
				params.appendNotice(
					params.t("banWordNoticeLine", {
						label: params.t("banWordWarnNotice"),
						file: path.basename(filePath),
						hits: hits.join(params.t("listSep")),
					}),
					"warn",
				);
			},
		modelRuntime: params.modelRuntime,
		model: params.model,
		resolveSubagentModel: (requestedModel) =>
			resolveSubagentModel({
				requestedModel,
				availableModels: params.getAvailableModels(),
				settings: params.globalSettings,
				mainModel: params.getCurrentMainModel() ?? params.model,
			}),
		thinkingLevel: params.globalSettings.defaultThinkingLevel,
	});
}
