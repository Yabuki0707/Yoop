import fs from "node:fs";
import path from "node:path";
import type { PiAgentSession, PiContainer, PiEditor, PiModelRuntime, PiTuiAltScreen, PiTuiModule } from "../agent/pi-bridge.js";
import { retryLastTurn } from "../agent/retry.js";
import { extractTranscriptMessages } from "../agent/session-history.js";
import { createYoopSession, type YoopSessionHandle } from "../agent/session.js";
import type { SubagentManager } from "../agent/subagents.js";
import { buildCompactInstructions, formatCompactionFailure } from "../core/compaction.js";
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
	lastUserPrompt: string | null;
	useFallback: boolean;
	availableModels: readonly ModelRef[];
	globalSettings: GlobalSettings;
	setStatusText: (text: string) => void;
	appendNotice: NoticeFn;
	runBusy: (task: () => Promise<void>) => Promise<void>;
}

export async function executeRetryAction(params: RetryActionParams): Promise<void> {
	let fallbackModel: ModelRef | undefined;
	if (params.useFallback) {
		fallbackModel = resolveFallbackModel(params.availableModels, params.globalSettings);
		if (!fallbackModel) {
			params.appendNotice("未设置备用模型，请先在 /model 中配置备用模型", "warn");
			return;
		}
		params.setStatusText(`备用接力(${fallbackModel.id})…`);
	} else {
		params.setStatusText("重试中…");
	}

	await params.runBusy(async () => {
		const res = await retryLastTurn(params.session, params.lastUserPrompt, { fallbackModel });
		if (!res.ok) {
			params.appendNotice(res.reason ?? "无可重试的请求", "warn");
		} else if (res.usedFallback && fallbackModel) {
			params.appendNotice(`已由备用模型 ${fallbackModel.id} 接力完成，并切回主模型`, "ok");
		}
	});
}

export interface CompactActionParams {
	session: PiAgentSession;
	extra: string;
	setStatusText: (text: string) => void;
	appendNotice: NoticeFn;
	runBusy: (task: () => Promise<void>) => Promise<void>;
}

export async function executeCompactAction(params: CompactActionParams): Promise<void> {
	const compact = params.session.compact;
	if (!compact) {
		params.appendNotice("当前会话不支持上下文压缩", "warn");
		return;
	}
	params.setStatusText("压缩上下文中…");
	await params.runBusy(async () => {
		try {
			const res = await compact.call(params.session, buildCompactInstructions(params.extra));
			const preview = res.summary.replace(/\s+/g, " ").trim().slice(0, 90);
			params.appendNotice(`上下文已压缩（压缩前 ${res.tokensBefore} tokens）：${preview}…`, "ok");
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
	appendNotice: NoticeFn,
): void {
	const copied = copyTextToClipboard(content);
	const statusTag = copied ? c.ok("已复制") : c.warn("未自动复制");
	const headerLabel = `外部 Agent 提示词 · ${statusTag} ${c.subtle("（可直接拖选复制）")}`;

	const headerBar = {
		invalidate() {},
		render(width: number): string[] {
			const w = Math.max(24, width);
			const prefixPlain = `┌─ 外部 Agent 提示词 · ${copied ? "已复制" : "未自动复制"} （可直接拖选复制） `;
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
		appendNotice("未能自动写入剪贴板，请在上方青色区块内直接选中复制", "warn");
	}
	tui.requestRender();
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
	t: (key: string) => string;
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
			const title = toolName.toLowerCase() === "bash" ? "允许执行" : params.t("allowEdit");
			return await params.overlays.confirmDialog(title, summary, diffPreview);
		},
		subagentManager: params.subagentManager,
		askUiHandler,
		onFingerprintEvent: ({ type, path: filePath }) => {
			const label = type === "STALE" ? params.t("staleWarn") : params.t("unreadWarn");
			params.appendNotice(`[${label}] ${path.basename(filePath)} — ${params.t("rereadHint")}`, "warn");
		},
		onBanWordsWarning: ({ path: filePath, hits }) => {
			params.appendNotice(`[${params.t("banWordWarnNotice")}] ${path.basename(filePath)}: ${hits.join("、")}`, "warn");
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
