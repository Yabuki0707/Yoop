import type { GlobalSettings, ModelRef } from "./types.js";

export type ModelSlotSettings = Pick<
	Partial<GlobalSettings>,
	"subagentProvider" | "subagentModel" | "fallbackProvider" | "fallbackModel"
>;

export function formatModelLabel(provider: string | undefined, id: string | undefined): string {
	if (provider && id) return `${provider}/${id}`;
	if (id) return id;
	return "未设置";
}

export function findModelBySpec(
	availableModels: readonly ModelRef[] | null | undefined,
	spec: string | undefined,
): ModelRef | undefined {
	if (!availableModels || availableModels.length === 0 || !spec) return undefined;
	const trimmed = spec.trim();
	if (!trimmed) return undefined;

	const slashIdx = trimmed.indexOf("/");
	if (slashIdx > 0) {
		const provider = trimmed.slice(0, slashIdx);
		const id = trimmed.slice(slashIdx + 1);
		const exact = availableModels.find((m) => m.provider === provider && m.id === id);
		if (exact) return exact;
	}

	return availableModels.find((m) => m.id === trimmed);
}

function findBySlot(
	availableModels: readonly ModelRef[],
	provider: string | undefined,
	id: string | undefined,
): ModelRef | undefined {
	if (!id) return undefined;
	if (provider) {
		const exact = availableModels.find((m) => m.provider === provider && m.id === id);
		if (exact) return exact;
	}
	return availableModels.find((m) => m.id === id);
}

export interface ResolveSubagentModelParams {
	requestedModel?: string | undefined;
	availableModels: readonly ModelRef[];
	settings: ModelSlotSettings;
	mainModel: ModelRef | undefined;
}

export interface ResolveSubagentModelResult {
	model: ModelRef | undefined;
	warning?: string | undefined;
}

export function resolveSubagentModel(params: ResolveSubagentModelParams): ResolveSubagentModelResult {
	const defaultSub =
		findBySlot(params.availableModels, params.settings.subagentProvider, params.settings.subagentModel) ??
		params.mainModel;

	const requested = params.requestedModel?.trim();
	if (requested) {
		const explicit = findModelBySpec(params.availableModels, requested);
		if (explicit) return { model: explicit };
		const fallbackLabel = defaultSub ? formatModelLabel(defaultSub.provider, defaultSub.id) : "默认模型";
		return {
			model: defaultSub,
			warning: `未找到指定子代理模型「${requested}」，已回退至 ${fallbackLabel}`,
		};
	}

	return { model: defaultSub };
}

export function resolveFallbackModel(
	availableModels: readonly ModelRef[] | null | undefined,
	settings: ModelSlotSettings,
): ModelRef | undefined {
	if (!availableModels || availableModels.length === 0) return undefined;
	return findBySlot(availableModels, settings.fallbackProvider, settings.fallbackModel);
}
