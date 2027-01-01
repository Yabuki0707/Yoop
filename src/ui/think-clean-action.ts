import type { PiAgentSession, PiModelRuntime } from "../agent/pi-bridge.js";
import { runThinkingClean } from "../agent/thinking-clean.js";
import { getLanguageMeta, type TranslateFn } from "../core/i18n.js";
import { updateGlobalSettings } from "../core/paths.js";
import { parseThinkCleanArgs } from "../core/thinking-clean.js";
import type { GlobalSettings, PromptState, ThinkingDisplayMode } from "../core/types.js";
import type { NoticeFn } from "./session-actions.js";
import type { ThinkingBlockController } from "./thinking-block.js";

export function nextThinkingDisplayMode(cur: ThinkingDisplayMode): ThinkingDisplayMode {
	if (cur === "collapsed") return "expanded";
	if (cur === "expanded") return "hidden";
	return "collapsed";
}

export function cycleAndSaveThinkingDisplay(
	globalSettings: GlobalSettings,
	thinkingBlocks: ThinkingBlockController | null,
	t: TranslateFn,
	appendNotice: NoticeFn,
): void {
	const next = nextThinkingDisplayMode(globalSettings.thinkingDisplay ?? "collapsed");
	globalSettings.thinkingDisplay = next;
	updateGlobalSettings({ thinkingDisplay: next });
	thinkingBlocks?.applyGlobalMode(next);
	appendNotice(
		t("settingValueNotice", { label: t("thinkingDisplay"), value: t(`thinkingDisplay_${next}`) }),
		"info",
	);
}

export interface ThinkCleanActionParams {
	session: PiAgentSession;
	modelRuntime: PiModelRuntime | null;
	rawArgs: string;
	promptState: PromptState;
	thinkingBlocks: ThinkingBlockController | null;
	t: TranslateFn;
	setStatusText: (text: string) => void;
	setAbortController: (ac: AbortController | null) => void;
	appendNotice: NoticeFn;
	runBusy?: ((task: () => Promise<void>) => Promise<void>) | undefined;
	silentWhenEmpty?: boolean | undefined;
}

export async function executeThinkCleanAction(params: ThinkCleanActionParams): Promise<void> {
	const parsed = parseThinkCleanArgs(params.rawArgs);
	if (!parsed.ok) {
		params.appendNotice(parsed.reason, "warn");
		return;
	}
	if (!parsed.strip && !params.modelRuntime) {
		params.appendNotice(params.t("runtimeNotReady"), "err");
		return;
	}

	const hasCotLangModule = params.promptState.moduleIds.includes("cot-language");
	const cotLanguagePromptName = hasCotLangModule
		? getLanguageMeta(params.promptState.moduleOptions["cot-language"]?.language ?? params.promptState.defaultCotLanguage).promptName
		: null;

	const work = async (): Promise<void> => {
		const ac = new AbortController();
		params.setAbortController(ac);
		params.setStatusText(parsed.strip ? params.t("thinkCleanClearingStatus") : params.t("thinkCleanCleaningStatus"));
		try {
			const res = await runThinkingClean({
				session: params.session,
				modelRuntime: params.modelRuntime!,
				strip: parsed.strip,
				limitTurns: parsed.limitTurns,
				cotLanguagePromptName,
				signal: ac.signal,
				onProgress: (done, total) => {
					params.setStatusText(
						params.t(parsed.strip ? "thinkCleanClearingProgress" : "thinkCleanCleaningProgress", { done, total }),
					);
				},
			});
			if (!res.ok) {
				params.appendNotice(res.reason, res.aborted ? "warn" : "err");
				return;
			}
			if (res.cleanedEntries === 0) {
				if (!params.silentWhenEmpty) {
					params.appendNotice(params.t("thinkCleanNothingToClean"), "info");
				}
				return;
			}
			params.thinkingBlocks?.applyCleanUpdates(res.updates);
			const langNote = hasCotLangModule && cotLanguagePromptName
				? params.t("thinkCleanLangNote", { lang: cotLanguagePromptName })
				: "";
			const remNote = res.remainingTurns > 0 ? params.t("thinkCleanRemainingNote", { n: res.remainingTurns }) : "";
			const sigNote =
				res.strippedCryptoSignatures > 0 ? params.t("thinkCleanSigNote", { n: res.strippedCryptoSignatures }) : "";
			const redNote = res.skippedRedacted > 0 ? params.t("thinkCleanRedactedNote", { n: res.skippedRedacted }) : "";
			const summary =
				res.mode === "strip"
					? params.t("thinkCleanStripSummary", {
							turns: res.cleanedTurns,
							entries: res.cleanedEntries,
							chars: res.charsBefore,
							remNote,
							redNote,
						})
					: params.t("thinkCleanSummary", {
							turns: res.cleanedTurns,
							entries: res.cleanedEntries,
							before: res.charsBefore,
							after: res.charsAfter,
							langNote,
							remNote,
							sigNote,
							redNote,
						});
			params.appendNotice(summary, "ok");
		} finally {
			params.setAbortController(null);
			params.setStatusText("");
		}
	};

	if (params.runBusy) await params.runBusy(work);
	else await work();
}

export async function runPromptWithOptionalAutoClean(params: {
	text: string;
	session: PiAgentSession;
	modelRuntime: PiModelRuntime | null;
	autoClean: boolean;
	shouldSkipAutoClean: () => boolean;
	getPromptState: () => PromptState;
	thinkingBlocks: ThinkingBlockController | null;
	t: TranslateFn;
	setStatusText: (text: string) => void;
	setAbortController: (ac: AbortController | null) => void;
	appendNotice: NoticeFn;
}): Promise<void> {
	await params.session.prompt(params.text);
	if (params.autoClean && !params.shouldSkipAutoClean()) {
		await executeThinkCleanAction({
			session: params.session,
			modelRuntime: params.modelRuntime,
			rawArgs: "1",
			promptState: params.getPromptState(),
			thinkingBlocks: params.thinkingBlocks,
			t: params.t,
			setStatusText: params.setStatusText,
			setAbortController: params.setAbortController,
			appendNotice: params.appendNotice,
			silentWhenEmpty: true,
		});
	}
}
