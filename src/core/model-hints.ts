import type { ModelRef } from "./types.js";

const SIZE_TOKENS = new Set(["flash", "mini", "nano", "haiku", "small", "tiny", "xxs", "iq2", "iq3"]);
const SIZE_B_TOKENS = /^(?:[1-9]|1[0-4]|27|32|35)b$/;

export function getModelSizeHint(model: ModelRef | null | undefined): string | null {
	if (!model) return null;
	const tokens = `${model.provider || ""}/${model.id || ""}`
		.toLowerCase()
		.split(/[^a-z0-9]+/)
		.filter(Boolean);
	if (tokens.some((token) => SIZE_TOKENS.has(token) || SIZE_B_TOKENS.test(token))) {
		return "Flash / 小参数档，建议用「短小喂饭」并显式喂入设定";
	}
	return null;
}
