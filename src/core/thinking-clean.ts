export const THINK_CLEAN_CUSTOM_TYPE = "yoop_think_clean";

const FIELD_NAME_REASONING_SIGNATURES = new Set(["reasoning_content", "reasoning", "reasoning_text"]);

export interface ThinkingContentBlock {
	type: string;
	text?: string | undefined;
	thinking?: string | undefined;
	thinkingSignature?: string | undefined;
	redacted?: boolean | undefined;
	[key: string]: unknown;
}

export interface SessionBranchMessageLike {
	role?: string | undefined;
	content?: string | readonly ThinkingContentBlock[] | undefined;
	stopReason?: string | undefined;
}

export interface SessionBranchEntryLike {
	id: string;
	type: string;
	message?: SessionBranchMessageLike | undefined;
	customType?: string | undefined;
	data?: unknown;
	firstKeptEntryId?: string | null | undefined;
	targetId?: string | undefined;
	replacement?: { content: string | readonly ThinkingContentBlock[] } | null | undefined;
}

export type ParseThinkCleanArgsResult =
	| { ok: true; strip: boolean; limitTurns: number | null }
	| { ok: false; reason: string };

export function parseThinkCleanArgs(rawArgs: string | null | undefined): ParseThinkCleanArgsResult {
	const tokens = (rawArgs ?? "").trim().split(/\s+/).filter(Boolean);
	let strip = false;
	let limitTurns: number | null = null;

	for (const tok of tokens) {
		if (tok === "--strip" || tok === "-s") {
			strip = true;
			continue;
		}
		if (/^\d+$/.test(tok)) {
			const n = Number(tok);
			if (!Number.isSafeInteger(n) || n <= 0) {
				return { ok: false, reason: "轮数必须是大于 0 的整数" };
			}
			if (limitTurns !== null) {
				return { ok: false, reason: "只能指定一个轮数参数" };
			}
			limitTurns = n;
			continue;
		}
		return { ok: false, reason: `无效参数：${tok}（用法：/think-clean [轮数] [--strip]）` };
	}

	return { ok: true, strip, limitTurns };
}

export function isFieldNameReasoningSignature(sig: string | undefined): boolean {
	return typeof sig === "string" && FIELD_NAME_REASONING_SIGNATURES.has(sig);
}

function getEffectiveContextEntries(branch: readonly SessionBranchEntryLike[]): SessionBranchEntryLike[] {
	let compactionIdx = -1;
	for (let i = 0; i < branch.length; i++) {
		if (branch[i]?.type === "compaction") compactionIdx = i;
	}
	if (compactionIdx < 0) return [...branch];

	const compaction = branch[compactionIdx]!;
	const out: SessionBranchEntryLike[] = [compaction];
	let foundFirstKept = false;
	for (let i = 0; i < compactionIdx; i++) {
		const entry = branch[i]!;
		if (entry.id === compaction.firstKeptEntryId) foundFirstKept = true;
		if (foundFirstKept && !(entry.type === "message" && entry.message?.role === "system")) {
			out.push(entry);
		}
	}
	for (let i = compactionIdx + 1; i < branch.length; i++) {
		out.push(branch[i]!);
	}
	return out;
}

export function collectCleanedEntryIds(branch: readonly SessionBranchEntryLike[]): Set<string> {
	const cleaned = new Set<string>();
	for (const entry of branch) {
		if (entry.type !== "custom" || entry.customType !== THINK_CLEAN_CUSTOM_TYPE) continue;
		const data = entry.data as { entryIds?: unknown } | null | undefined;
		if (!data || !Array.isArray(data.entryIds)) continue;
		for (const id of data.entryIds) {
			if (typeof id === "string" && id.length > 0) cleaned.add(id);
		}
	}
	return cleaned;
}

export function isCleanableThinkingBlock(block: ThinkingContentBlock): boolean {
	return (
		block.type === "thinking" &&
		block.redacted !== true &&
		typeof block.thinking === "string" &&
		block.thinking.trim().length > 0
	);
}

export interface UncleanedThinkingEntry {
	id: string;
	content: ThinkingContentBlock[];
	rawThinking: string;
	hasRedacted: boolean;
}

export interface UncleanedThinkingTurn {
	turnIndex: number;
	entries: UncleanedThinkingEntry[];
}

export function findUncleanedThinkingTurns(
	branch: readonly SessionBranchEntryLike[],
	options: { limitTurns?: number | null | undefined } = {},
): UncleanedThinkingTurn[] {
	const contextEntries = getEffectiveContextEntries(branch);
	const cleanedIds = collectCleanedEntryIds(branch);

	const edits = new Map<string, { content: string | readonly ThinkingContentBlock[] } | null>();
	for (const entry of contextEntries) {
		if (entry.type === "context_edit" && typeof entry.targetId === "string") {
			edits.set(entry.targetId, entry.replacement ?? null);
		}
	}

	const turns: UncleanedThinkingTurn[] = [];
	let currentEntries: UncleanedThinkingEntry[] = [];
	let turnCounter = 0;

	const flushTurn = (): void => {
		if (currentEntries.length > 0) {
			turns.push({ turnIndex: turnCounter, entries: currentEntries });
			currentEntries = [];
		}
	};

	for (const entry of contextEntries) {
		if (entry.type !== "message" || !entry.message) continue;
		if (entry.message.role === "user") {
			flushTurn();
			turnCounter++;
			continue;
		}
		if (entry.message.role !== "assistant") continue;
		if (entry.message.stopReason === "error") continue;
		if (cleanedIds.has(entry.id)) continue;

		const rawContent = edits.has(entry.id)
			? edits.get(entry.id) === null
				? null
				: edits.get(entry.id)!.content
			: entry.message.content;
		if (!Array.isArray(rawContent)) continue;

		const cleanableBlocks = rawContent.filter(isCleanableThinkingBlock);
		if (cleanableBlocks.length === 0) continue;

		const hasRedacted = rawContent.some((b) => b.type === "thinking" && b.redacted === true);
		const rawThinking = cleanableBlocks
			.map((b) => (b.thinking ?? "").trim())
			.filter(Boolean)
			.join("\n\n");

		currentEntries.push({
			id: entry.id,
			content: rawContent.map((b) => ({ ...b })),
			rawThinking,
			hasRedacted,
		});
	}
	flushTurn();

	const limit = options.limitTurns;
	if (typeof limit === "number" && limit > 0 && turns.length > limit) {
		return turns.slice(turns.length - limit);
	}
	return turns;
}

export interface RewriteOptions {
	mode: "summary" | "strip";
	summary?: string | undefined;
}

export interface RewriteResult {
	omit: boolean;
	content: ThinkingContentBlock[];
	strippedCryptoSignatures: number;
}

export function rewriteAssistantContentWithCleanedThinking(
	content: readonly ThinkingContentBlock[],
	options: RewriteOptions,
): RewriteResult {
	let strippedCryptoSignatures = 0;

	if (options.mode === "strip") {
		const kept = content
			.filter((b) => !isCleanableThinkingBlock(b))
			.map((b) => ({ ...b }));
		return {
			omit: kept.length === 0,
			content: kept,
			strippedCryptoSignatures,
		};
	}

	const summaryText = (options.summary ?? "").trim();
	const out: ThinkingContentBlock[] = [];
	let insertedSummary = false;

	for (const block of content) {
		if (!isCleanableThinkingBlock(block)) {
			out.push({ ...block });
			continue;
		}
		if (insertedSummary) continue;
		insertedSummary = true;

		const sig = block.thinkingSignature;
		const nextBlock: ThinkingContentBlock = {
			...block,
			thinking: summaryText,
		};
		if (sig && !isFieldNameReasoningSignature(sig)) {
			delete nextBlock.thinkingSignature;
			strippedCryptoSignatures++;
		}
		out.push(nextBlock);
	}

	return {
		omit: out.length === 0,
		content: out,
		strippedCryptoSignatures,
	};
}

export function buildThinkingCleanPrompt(params: {
	rawThinking: string;
	cotLanguagePromptName: string | null;
}): { systemPrompt: string; userPrompt: string } {
	const langRule = params.cotLanguagePromptName
		? `语言硬性要求：必须严格使用「${params.cotLanguagePromptName}」输出，即使原始思维链混有其他语言也统一改写为该语言。`
		: "语言要求：保持原始思维链使用的语言输出，不要翻译或切换语言。";

	const systemPrompt = [
		"你是小说写作 Agent 的思维链洁净器。",
		"把杂乱、反复纠结、带八股味或做题味的内部思考草稿，提炼成干净利落的创作构思备忘，避免杂乱草稿污染后续正文的人味。",
		langRule,
		"保留：已敲定的情节/场景/动作推进、人物动机与语气取舍、视角与节奏控制、伏笔与未决线索。",
		"删掉：自我怀疑（等等/不对/再想想）、编号清单式八股、指令复述、套话与废话。",
		"输出：直接输出 2-5 句简练纯文本构思，不加标题、不加前后寒暄、不加 XML 标签。",
	].join("\n");

	return {
		systemPrompt,
		userPrompt: `原始思维链：\n${params.rawThinking.trim()}`,
	};
}

export function extractCleanedSummaryText(message: {
	content?: string | readonly ThinkingContentBlock[] | undefined;
}): string {
	let raw = "";
	if (typeof message.content === "string") {
		raw = message.content;
	} else if (Array.isArray(message.content)) {
		raw = message.content
			.filter((b) => b.type === "text" && typeof b.text === "string")
			.map((b) => b.text ?? "")
			.join("\n");
	}
	return raw
		.replace(/<\/?(?:summary|thinking|reasoning|memo)>/gi, "")
		.replace(/\s+\n/g, "\n")
		.replace(/\n{3,}/g, "\n\n")
		.trim();
}
