import type { DiscoveredModel, DiscoveryKind, ModelDiscoveryResult } from "./provider-types.js";

export interface FetchResponseLike {
	ok: boolean;
	status: number;
	json(): Promise<unknown>;
}

export type FetchLike = (
	url: string,
	init?: { headers?: Record<string, string>; signal?: AbortSignal },
) => Promise<FetchResponseLike>;

export interface DiscoverModelsParams {
	baseUrl: string;
	apiKey?: string | undefined;
	discoveryKind: DiscoveryKind;
	fetchImpl?: FetchLike | undefined;
	timeoutMs?: number | undefined;
}

function trimSlash(url: string): string {
	return url.trim().replace(/\/+$/, "");
}

function authHeaders(apiKey: string | undefined): Record<string, string> {
	const key = apiKey?.trim();
	return key ? { Authorization: `Bearer ${key}` } : {};
}

function parseInputModalities(raw: unknown): Array<"text" | "image"> | undefined {
	if (!Array.isArray(raw)) return undefined;
	const out: Array<"text" | "image"> = [];
	if (raw.includes("text")) out.push("text");
	if (raw.includes("image")) out.push("image");
	return out.length > 0 ? out : undefined;
}

function parseOpenAiList(payload: unknown, rich: boolean): DiscoveredModel[] {
	const data = (payload as { data?: unknown })?.data;
	if (!Array.isArray(data)) return [];
	const models: DiscoveredModel[] = [];
	for (const item of data) {
		if (!item || typeof item !== "object") continue;
		const rec = item as Record<string, unknown>;
		if (typeof rec.id !== "string" || !rec.id.trim()) continue;
		const m: DiscoveredModel = { id: rec.id.trim() };
		if (typeof rec.name === "string" && rec.name.trim()) m.name = rec.name.trim();
		if (rich) {
			if (typeof rec.context_window === "number" && rec.context_window > 0) m.contextWindow = rec.context_window;
			if (typeof rec.max_output_tokens === "number" && rec.max_output_tokens > 0) m.maxTokens = rec.max_output_tokens;
			const modalities = (rec.modalities as { input?: unknown } | undefined)?.input;
			const parsedIn = parseInputModalities(modalities);
			if (parsedIn) m.input = parsedIn;
			if (Array.isArray(rec.supported_reasoning_levels) && rec.supported_reasoning_levels.length > 0) {
				m.reasoning = true;
			}
		}
		models.push(m);
	}
	return models;
}

async function fetchJsonWithTimeout(
	fetchFn: FetchLike,
	url: string,
	headers: Record<string, string>,
	timeoutMs: number,
): Promise<{ ok: true; data: unknown } | { ok: false; error: string }> {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), timeoutMs);
	try {
		const res = await fetchFn(url, { headers, signal: controller.signal });
		if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
		return { ok: true, data: await res.json() };
	} catch (err) {
		return { ok: false, error: err instanceof Error ? err.message : String(err) };
	} finally {
		clearTimeout(timer);
	}
}

export async function discoverProviderModels(params: DiscoverModelsParams): Promise<ModelDiscoveryResult> {
	const base = trimSlash(params.baseUrl);
	if (!base || params.discoveryKind === "none") {
		return { ok: false, models: [], error: "不支持自动拉取模型列表" };
	}
	const fetchFn: FetchLike = params.fetchImpl ?? (globalThis.fetch as unknown as FetchLike);
	const timeoutMs = params.timeoutMs ?? 6000;
	const headers = authHeaders(params.apiKey);

	if (params.discoveryKind === "ollama") {
		const origin = base.replace(/\/v1$/i, "");
		const tagsRes = await fetchJsonWithTimeout(fetchFn, `${origin}/api/tags`, {}, timeoutMs);
		if (tagsRes.ok) {
			const list = (tagsRes.data as { models?: unknown })?.models;
			if (Array.isArray(list)) {
				const models = list
					.map((m) => (m as { name?: unknown; model?: unknown })?.name ?? (m as { model?: unknown })?.model)
					.filter((id): id is string => typeof id === "string" && id.trim().length > 0)
					.map((id) => ({ id: id.trim(), name: id.trim() }));
				return { ok: true, models };
			}
		}
		const fb = await fetchJsonWithTimeout(fetchFn, `${base}/models`, headers, timeoutMs);
		if (!fb.ok) return { ok: false, models: [], error: fb.error };
		return { ok: true, models: parseOpenAiList(fb.data, false) };
	}

	if (params.discoveryKind === "gemini") {
		const key = encodeURIComponent(params.apiKey?.trim() ?? "");
		const res = await fetchJsonWithTimeout(fetchFn, `${base}/models?key=${key}`, {}, timeoutMs);
		if (!res.ok) return { ok: false, models: [], error: res.error };
		const list = (res.data as { models?: unknown })?.models;
		if (!Array.isArray(list)) return { ok: true, models: [] };
		const models: DiscoveredModel[] = [];
		for (const item of list) {
			if (!item || typeof item !== "object") continue;
			const rec = item as Record<string, unknown>;
			const methods = Array.isArray(rec.supportedGenerationMethods) ? rec.supportedGenerationMethods : [];
			if (methods.length > 0 && !methods.includes("generateContent")) continue;
			const rawName = typeof rec.name === "string" ? rec.name : "";
			const id = rawName.replace(/^models\//, "").trim();
			if (!id) continue;
			models.push({
				id,
				name: typeof rec.displayName === "string" && rec.displayName.trim() ? rec.displayName.trim() : id,
			});
		}
		return { ok: true, models };
	}

	const res = await fetchJsonWithTimeout(fetchFn, `${base}/models`, headers, timeoutMs);
	if (!res.ok) return { ok: false, models: [], error: res.error };
	return { ok: true, models: parseOpenAiList(res.data, params.discoveryKind === "magpie") };
}
