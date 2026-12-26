import { removeProviderFromRuntime, syncProviderToRuntime } from "../../agent/provider-runtime.js";
import type { PiSelectItem } from "../../agent/pi-bridge.js";
import { discoverProviderModels } from "../../core/provider-discovery.js";
import {
	getProviderPreset,
	listProviderGroups,
	loadConfiguredProviders,
	removeConfiguredProvider,
	saveConfiguredProvider,
} from "../../core/providers.js";
import type { ConfiguredModelEntry, ConfiguredProvider, ProviderApi, ProviderPreset } from "../../core/provider-types.js";
import { c } from "../theme.js";
import type { MenuContext } from "./types.js";

const API_PROTOCOLS: readonly { value: ProviderApi; label: string }[] = [
	{ value: "openai-completions", label: "OpenAI Chat Completions (/v1/chat/completions)" },
	{ value: "openai-responses", label: "OpenAI Responses (/v1/responses)" },
	{ value: "anthropic-messages", label: "Anthropic Messages (/v1/messages)" },
	{ value: "google-generative-ai", label: "Google Gemini Native (v1beta)" },
];

function parseManualModels(raw: string): ConfiguredModelEntry[] {
	return [...new Set(raw.split(/[\r\n,，、]+/).map((s) => s.trim()).filter(Boolean))].map((id) => ({
		id,
		name: id,
	}));
}

async function refreshRuntimeModels(ctx: MenuContext): Promise<void> {
	const runtime = ctx.getModelRuntime();
	if (!runtime) return;
	const models = [...(await runtime.getAvailable())];
	ctx.setAvailableModels(models);
	ctx.updateStatusBar();
}

async function discoverOrPromptModels(
	ctx: MenuContext,
	preset: ProviderPreset,
	baseUrl: string,
	apiKey: string,
	existing: ConfiguredModelEntry[],
): Promise<ConfiguredModelEntry[]> {
	const resolvedKey =
		apiKey.startsWith("$") && /^[A-Za-z_][A-Za-z0-9_]*$/.test(apiKey.slice(1))
			? process.env[apiKey.slice(1)] ?? ""
			: apiKey || preset.defaultApiKey || "";

	if (preset.discoveryKind !== "none" && baseUrl) {
		ctx.appendNotice(`正在探测 ${baseUrl} 模型列表…`, "info");
		const res = await discoverProviderModels({
			baseUrl,
			apiKey: resolvedKey,
			discoveryKind: preset.discoveryKind,
		});
		if (res.ok && res.models.length > 0) {
			ctx.appendNotice(`发现 ${res.models.length} 个模型`, "ok");
			return res.models.map((m) => ({
				id: m.id,
				name: m.name ?? m.id,
				reasoning: m.reasoning,
				contextWindow: m.contextWindow,
				maxTokens: m.maxTokens,
				input: m.input,
			}));
		}
		if (!res.ok) {
			ctx.appendNotice(`自动拉取失败（${res.error ?? "未知"}），改用预设/手动输入`, "warn");
		}
	}

	const fallbackIds =
		existing.length > 0 ? existing.map((m) => m.id) : preset.sampleModels;
	if (preset.piBuiltinId && fallbackIds.length === 0) return [];
	const input = await ctx.overlays.promptTextInput("模型 ID（逗号分隔）", {
		subtitle: preset.label,
		initialValue: fallbackIds.join(", "),
		hint: "Enter 保存 · 留空使用内置目录",
	});
	if (input === null) return existing;
	return input.trim() ? parseManualModels(input) : [];
}

async function addProviderFlow(ctx: MenuContext): Promise<void> {
	const groups = listProviderGroups();
	const groupPicked = await ctx.overlays.selectMenu(
		"选择模型厂商 (18 家)",
		groups.map((g) => ({
			value: g.group,
			label: g.groupLabel,
			description: g.presets.length > 1 ? `${g.presets.length} 种接入` : g.presets[0]?.baseUrl || "自定义",
		})),
		{ searchable: true, maxVisible: 12, width: "78%" },
	);
	if (!groupPicked) return;
	const group = groups.find((g) => g.group === groupPicked);
	if (!group || group.presets.length === 0) return;

	let preset = group.presets[0]!;
	if (group.presets.length > 1) {
		const presetId = await ctx.overlays.selectMenu(
			group.groupLabel,
			group.presets.map((p) => ({
				value: p.presetId,
				label: p.label,
				description: p.baseUrl || p.api,
			})),
			{ width: "84%" },
		);
		if (!presetId) return;
		const found = group.presets.find((p) => p.presetId === presetId);
		if (!found) return;
		preset = found;
	}

	let api: ProviderApi = preset.api;
	let id = preset.presetId;
	let name = preset.label;
	if (preset.mode === "custom") {
		const customId = await ctx.overlays.promptTextInput("自定义厂商 ID", {
			subtitle: "英文字母/数字/连字符",
			initialValue: "custom",
		});
		if (!customId) return;
		id = customId;
		name = customId;
		const proto = await ctx.overlays.selectMenu(
			"接口协议",
			API_PROTOCOLS.map((p) => ({ value: p.value, label: p.label })),
		);
		if (!proto) return;
		api = proto as ProviderApi;
	}

	const baseUrl = await ctx.overlays.promptTextInput("API Base URL", {
		subtitle: name,
		initialValue: preset.baseUrl,
	});
	if (baseUrl === null || !baseUrl.trim()) return;

	const keyHint = preset.requiresApiKey
		? preset.envKey
			? `可填密钥或 $${preset.envKey}`
			: "填入 API Key"
		: `本地/网关可留空（默认 ${preset.defaultApiKey ?? "none"}）`;
	const rawKey = await ctx.overlays.promptTextInput("API Key", {
		subtitle: keyHint,
		initialValue: preset.requiresApiKey && preset.envKey ? `$${preset.envKey}` : "",
	});
	if (rawKey === null) return;

	const models = await discoverOrPromptModels(ctx, preset, baseUrl.trim(), rawKey.trim(), []);
	const entry: ConfiguredProvider = {
		id,
		presetId: preset.presetId,
		...(preset.piBuiltinId ? { piBuiltinId: preset.piBuiltinId } : {}),
		name,
		api,
		baseUrl: baseUrl.trim(),
		apiKey: rawKey.trim(),
		enabled: true,
		models,
		...(preset.thinkingFormat ? { thinkingFormat: preset.thinkingFormat } : {}),
	};

	saveConfiguredProvider(entry);
	const runtime = ctx.getModelRuntime();
	if (runtime) await syncProviderToRuntime(runtime, entry);
	await refreshRuntimeModels(ctx);
	ctx.appendNotice(`已添加厂商：${entry.name}`, "ok");
}

async function editProviderFlow(ctx: MenuContext, entry: ConfiguredProvider): Promise<void> {
	const preset = getProviderPreset(entry.presetId);
	const action = await ctx.overlays.selectMenu(
		entry.name,
		[
			{ value: "key", label: `API Key：${entry.apiKey ? "已配置" : "默认/空"}` },
			{ value: "url", label: `Base URL：${entry.baseUrl}` },
			{ value: "discover", label: `刷新 / 编辑模型 (${entry.models.length})` },
			{ value: "toggle", label: `状态：${entry.enabled ? "已启用" : "已停用"}` },
			{ value: "delete", label: c.err("删除此配置") },
		],
		{ subtitle: entry.id, width: "80%" },
	);
	if (!action) return;

	const runtime = ctx.getModelRuntime();
	if (action === "delete") {
		removeConfiguredProvider(entry.id);
		if (runtime) await removeProviderFromRuntime(runtime, entry);
		await refreshRuntimeModels(ctx);
		ctx.appendNotice(`已删除厂商：${entry.name}`, "warn");
		return;
	}

	const next: ConfiguredProvider = { ...entry };
	if (action === "key") {
		const rawKey = await ctx.overlays.promptTextInput("API Key", { initialValue: entry.apiKey });
		if (rawKey === null) return;
		next.apiKey = rawKey.trim();
	} else if (action === "url") {
		const nextUrl = await ctx.overlays.promptTextInput("API Base URL", { initialValue: entry.baseUrl });
		if (!nextUrl) return;
		next.baseUrl = nextUrl.trim();
	} else if (action === "discover" && preset) {
		next.models = await discoverOrPromptModels(ctx, preset, next.baseUrl, next.apiKey, entry.models);
	} else if (action === "toggle") {
		next.enabled = !entry.enabled;
	}

	saveConfiguredProvider(next);
	if (runtime) await syncProviderToRuntime(runtime, next);
	await refreshRuntimeModels(ctx);
	ctx.appendNotice(`已更新厂商：${next.name}`, "ok");
}

export async function runProviderMenu(ctx: MenuContext): Promise<void> {
	while (true) {
		const configured = loadConfiguredProviders();
		const items: Array<PiSelectItem<string>> = [
			{ value: "__add__", label: "＋ 添加厂商 / API 预设 (18 家)", description: "API / 订阅套餐 / 本地 / 网关" },
			...configured.map((p) => ({
				value: p.id,
				label: `${p.enabled ? "●" : "○"} ${p.name}`,
				description: `${p.baseUrl} · ${p.models.length} 模型`,
			})),
		];
		const picked = await ctx.overlays.selectMenu("模型厂商与 API 预设", items, {
			maxVisible: 12,
			width: "84%",
		});
		if (!picked) return;
		if (picked === "__add__") {
			await addProviderFlow(ctx);
			continue;
		}
		const target = configured.find((p) => p.id === picked);
		if (target) await editProviderFlow(ctx, target);
	}
}
