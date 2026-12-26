import type { PiAgentSession, PiModelRuntime } from "../agent/pi-bridge.js";
import { runThinkingClean } from "../agent/thinking-clean.js";
import { getLanguageMeta } from "../core/i18n.js";
import { saveGlobalSettings } from "../core/paths.js";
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
	t: (key: string) => string,
	appendNotice: NoticeFn,
): void {
	const next = nextThinkingDisplayMode(globalSettings.thinkingDisplay ?? "collapsed");
	globalSettings.thinkingDisplay = next;
	saveGlobalSettings(globalSettings);
	thinkingBlocks?.applyGlobalMode(next);
	appendNotice(`${t("thinkingDisplay")}：${t(`thinkingDisplay_${next}`)}`, "info");
}

export interface ThinkCleanActionParams {
	session: PiAgentSession;
	modelRuntime: PiModelRuntime | null;
	rawArgs: string;
	promptState: PromptState;
	thinkingBlocks: ThinkingBlockController | null;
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
		params.appendNotice("模型运行时未就绪", "err");
		return;
	}

	const hasCotLangModule = params.promptState.moduleIds.includes("cot-language");
	const cotLanguagePromptName = hasCotLangModule
		? getLanguageMeta(params.promptState.moduleOptions["cot-language"]?.language ?? params.promptState.defaultCotLanguage).promptName
		: null;

	const work = async (): Promise<void> => {
		const ac = new AbortController();
		params.setAbortController(ac);
		params.setStatusText(parsed.strip ? "清空思维链…" : "洁净思维链…");
		try {
			const res = await runThinkingClean({
				session: params.session,
				modelRuntime: params.modelRuntime!,
				strip: parsed.strip,
				limitTurns: parsed.limitTurns,
				cotLanguagePromptName,
				signal: ac.signal,
				onProgress: (done, total) => {
					params.setStatusText(`${parsed.strip ? "清空思维链" : "洁净思维链"} ${done}/${total}…`);
				},
			});
			if (!res.ok) {
				params.appendNotice(res.reason, res.aborted ? "warn" : "err");
				return;
			}
			if (res.cleanedEntries === 0) {
				if (!params.silentWhenEmpty) {
					params.appendNotice("没有需要清洗的未洗思维链", "info");
				}
				return;
			}
			params.thinkingBlocks?.applyCleanUpdates(res.updates);
			const langNote = hasCotLangModule && cotLanguagePromptName ? ` · 语言：${cotLanguagePromptName}` : "";
			const remNote = res.remainingTurns > 0 ? ` · 剩 ${res.remainingTurns} 轮未洗` : "";
			const sigNote = res.strippedCryptoSignatures > 0 ? ` · 已剥离 ${res.strippedCryptoSignatures} 个厂商签名` : "";
			const redNote = res.skippedRedacted > 0 ? ` · 保留 ${res.skippedRedacted} 个加密块` : "";
			const summary =
				res.mode === "strip"
					? `已清空 ${res.cleanedTurns} 轮 / ${res.cleanedEntries} 条思维链（移除 ${res.charsBefore} 字${remNote}${redNote}）`
					: `已洁净 ${res.cleanedTurns} 轮 / ${res.cleanedEntries} 条思维链（${res.charsBefore} → ${res.charsAfter} 字${langNote}${remNote}${sigNote}${redNote}）`;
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
			setStatusText: params.setStatusText,
			setAbortController: params.setAbortController,
			appendNotice: params.appendNotice,
			silentWhenEmpty: true,
		});
	}
}
