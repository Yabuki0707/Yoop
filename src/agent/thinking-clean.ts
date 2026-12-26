import {
	buildThinkingCleanPrompt,
	extractCleanedSummaryText,
	findUncleanedThinkingTurns,
	rewriteAssistantContentWithCleanedThinking,
	THINK_CLEAN_CUSTOM_TYPE,
	type SessionBranchEntryLike,
	type UncleanedThinkingEntry,
} from "../core/thinking-clean.js";
import type { PiAgentSession, PiModelRuntime } from "./pi-bridge.js";

export interface ThinkingCleanEntryUpdate {
	entryId: string;
	rawThinking: string;
	cleanedThinking: string | null;
}

export interface RunThinkingCleanParams {
	session: PiAgentSession;
	modelRuntime: PiModelRuntime;
	strip: boolean;
	limitTurns: number | null;
	cotLanguagePromptName: string | null;
	signal?: AbortSignal | undefined;
	onProgress?: ((done: number, total: number) => void) | undefined;
}

export type RunThinkingCleanResult =
	| {
			ok: true;
			mode: "summary" | "strip";
			cleanedTurns: number;
			cleanedEntries: number;
			charsBefore: number;
			charsAfter: number;
			skippedRedacted: number;
			remainingTurns: number;
			strippedCryptoSignatures: number;
			updates: ThinkingCleanEntryUpdate[];
	  }
	| {
			ok: false;
			aborted: boolean;
			reason: string;
	  };

export function countUncleanedThinkingTurns(session: PiAgentSession | null | undefined): number {
	const sm = session?.sessionManager;
	if (!sm) return 0;
	const branch = sm.getBranch() as unknown as SessionBranchEntryLike[];
	return findUncleanedThinkingTurns(branch).length;
}

async function summarizeSingleEntry(
	modelRuntime: PiModelRuntime,
	model: NonNullable<PiAgentSession["model"]>,
	entry: UncleanedThinkingEntry,
	cotLanguagePromptName: string | null,
	signal?: AbortSignal,
): Promise<string> {
	if (!modelRuntime.completeSimple) {
		throw new Error("当前模型运行时不支持无状态摘要调用（completeSimple）");
	}
	const { systemPrompt, userPrompt } = buildThinkingCleanPrompt({
		rawThinking: entry.rawThinking,
		cotLanguagePromptName,
	});
	const context = {
		systemPrompt,
		messages: [{ role: "user" as const, content: [{ type: "text" as const, text: userPrompt }], timestamp: Date.now() }],
	};

	const callOnce = async (withTemperature: boolean) => {
		const res = await modelRuntime.completeSimple!(model, context, {
			...(withTemperature ? { temperature: 0.2 } : {}),
			maxTokens: 1024,
			signal,
		});
		if (res.stopReason === "error") {
			throw new Error(res.errorMessage || "模型返回错误");
		}
		if (res.stopReason === "aborted") {
			throw new Error("aborted");
		}
		return res;
	};

	let res;
	try {
		res = await callOnce(true);
	} catch (err) {
		const msg = err instanceof Error ? err.message : String(err);
		if (signal?.aborted || /abort/i.test(msg)) throw err;
		if (/temperature/i.test(msg)) {
			res = await callOnce(false);
		} else {
			throw err;
		}
	}

	const summary = extractCleanedSummaryText(res);
	if (!summary) {
		throw new Error("主模型返回了空的洁净摘要");
	}
	return summary;
}

export async function runThinkingClean(params: RunThinkingCleanParams): Promise<RunThinkingCleanResult> {
	const sm = params.session.sessionManager;
	if (!sm) {
		return { ok: false, aborted: false, reason: "当前会话不支持修改历史思维链" };
	}
	const branch = sm.getBranch() as unknown as SessionBranchEntryLike[];
	const allUncleaned = findUncleanedThinkingTurns(branch);
	const selectedTurns = findUncleanedThinkingTurns(branch, { limitTurns: params.limitTurns });
	const entriesToClean = selectedTurns.flatMap((t) => t.entries);

	if (entriesToClean.length === 0) {
		return {
			ok: true,
			mode: params.strip ? "strip" : "summary",
			cleanedTurns: 0,
			cleanedEntries: 0,
			charsBefore: 0,
			charsAfter: 0,
			skippedRedacted: 0,
			remainingTurns: 0,
			strippedCryptoSignatures: 0,
			updates: [],
		};
	}

	const mode: "summary" | "strip" = params.strip ? "strip" : "summary";
	const mainModel = params.session.model;
	if (mode === "summary" && !mainModel) {
		return { ok: false, aborted: false, reason: "主模型未就绪（请先用 /model 选择模型）" };
	}

	const pendingEdits: Array<{
		entry: UncleanedThinkingEntry;
		omit: boolean;
		content: ReturnType<typeof rewriteAssistantContentWithCleanedThinking>["content"];
		cleanedThinking: string | null;
		strippedCryptoSignatures: number;
	}> = [];

	let charsBefore = 0;
	let charsAfter = 0;
	let skippedRedacted = 0;

	try {
		for (let i = 0; i < entriesToClean.length; i++) {
			if (params.signal?.aborted) {
				return { ok: false, aborted: true, reason: "已中止思维链洁净（未写入任何改动）" };
			}
			const entry = entriesToClean[i]!;
			charsBefore += entry.rawThinking.length;
			if (entry.hasRedacted) skippedRedacted++;

			let summary: string | undefined;
			if (mode === "summary") {
				summary = await summarizeSingleEntry(
					params.modelRuntime,
					mainModel!,
					entry,
					params.cotLanguagePromptName,
					params.signal,
				);
				charsAfter += summary.length;
			}

			const rewritten = rewriteAssistantContentWithCleanedThinking(entry.content, {
				mode,
				summary,
			});
			pendingEdits.push({
				entry,
				omit: rewritten.omit,
				content: rewritten.content,
				cleanedThinking: mode === "summary" ? (summary ?? "") : null,
				strippedCryptoSignatures: rewritten.strippedCryptoSignatures,
			});
			params.onProgress?.(i + 1, entriesToClean.length);
		}
	} catch (err) {
		const msg = err instanceof Error ? err.message : String(err);
		const aborted = Boolean(params.signal?.aborted || /abort/i.test(msg));
		return {
			ok: false,
			aborted,
			reason: aborted ? "已中止思维链洁净（未写入任何改动）" : `思维链洁净失败：${msg}`,
		};
	}

	if (params.signal?.aborted) {
		return { ok: false, aborted: true, reason: "已中止思维链洁净（未写入任何改动）" };
	}

	let strippedCryptoSignatures = 0;
	const entryIds: string[] = [];
	const updates: ThinkingCleanEntryUpdate[] = [];
	for (const item of pendingEdits) {
		sm.appendContextEdit(
			item.entry.id,
			item.omit ? null : { content: item.content as Array<{ type: string; [key: string]: unknown }> },
		);
		entryIds.push(item.entry.id);
		strippedCryptoSignatures += item.strippedCryptoSignatures;
		updates.push({
			entryId: item.entry.id,
			rawThinking: item.entry.rawThinking,
			cleanedThinking: item.cleanedThinking,
		});
	}

	sm.appendCustomEntry(THINK_CLEAN_CUSTOM_TYPE, {
		entryIds,
		mode,
		cleanedAt: Date.now(),
	});

	const projection = sm.buildSessionProjection();
	params.session.agent?.replaceMessages?.(projection.messages);

	return {
		ok: true,
		mode,
		cleanedTurns: selectedTurns.length,
		cleanedEntries: entryIds.length,
		charsBefore,
		charsAfter,
		skippedRedacted,
		remainingTurns: Math.max(0, allUncleaned.length - selectedTurns.length),
		strippedCryptoSignatures,
		updates,
	};
}
