export interface ContextUsageLike {
	tokens: number | null;
	contextWindow: number;
	percent: number | null;
}

export interface FormattedContextUsage {
	text: string;
	level: "normal" | "warn" | "danger";
}

export const NARRATIVE_COMPACT_INSTRUCTIONS = [
	"请按小说创作交接单格式压缩前文，保留继续写作必需的全部硬信息：",
	"1. 已确立的硬事实与世界观（时间线、地点、规则、不可逆事件、已定稿章节结论）；",
	"2. 当前场景物理状态（时间点、天气环境、在场人物、位置关系、伤势/状态、关键随身物品）；",
	"3. 未回收的伏笔、悬念钩子、人物核心动机与尚未兑现的承诺；",
	"4. 叙事约束（人称视角、文风腔调、节奏要求及作者明确否决过的写法）；",
	"5. 下一步待写目标与未完成事项。",
	"弃用废稿、试探性闲聊与重复工具输出可直接折叠省略。",
].join("\n");

export function buildCompactInstructions(extra?: string | undefined): string {
	const trimmed = extra?.trim();
	if (!trimmed) return NARRATIVE_COMPACT_INSTRUCTIONS;
	return `${NARRATIVE_COMPACT_INSTRUCTIONS}\n\n作者额外重点保留要求：\n${trimmed}`;
}

export interface FormattedCompactionFailure {
	message: string;
	level: "info" | "warn";
}

export function formatCompactionFailure(rawError: string): FormattedCompactionFailure {
	const cleaned = (rawError || "")
		.replace(/^(?:Auto-compaction|Compaction|Context overflow recovery)\s+failed:\s*/i, "")
		.trim();
	if (/nothing to compact|session too small/i.test(cleaned)) {
		return { message: "当前会话内容太少，无需压缩", level: "info" };
	}
	if (/already compacted/i.test(cleaned)) {
		return { message: "当前会话刚压缩过，无需重复压缩", level: "info" };
	}
	if (/compaction cancelled|aborted/i.test(cleaned)) {
		return { message: "已取消上下文压缩", level: "warn" };
	}
	return { message: `上下文压缩失败：${cleaned || "未知错误"}`, level: "warn" };
}

function formatTokenCount(n: number): string {
	if (n >= 1000) return `${Math.round(n / 1000)}k`;
	return `${Math.max(0, Math.round(n))}`;
}

export function formatContextUsage(usage: ContextUsageLike | undefined | null): FormattedContextUsage | null {
	if (!usage || usage.tokens === null || !Number.isFinite(usage.tokens) || usage.contextWindow <= 0) {
		return null;
	}
	const rawPercent =
		usage.percent !== null && Number.isFinite(usage.percent)
			? usage.percent
			: (usage.tokens / usage.contextWindow) * 100;
	const percent = Math.max(0, Math.round(rawPercent));
	const level: "normal" | "warn" | "danger" =
		rawPercent >= 85 ? "danger" : rawPercent >= 60 ? "warn" : "normal";
	return {
		text: `${formatTokenCount(usage.tokens)}/${formatTokenCount(usage.contextWindow)} ${percent}%`,
		level,
	};
}
