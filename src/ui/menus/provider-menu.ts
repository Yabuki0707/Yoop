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
	return [...new Set(raw.split(/[\r\n,\uFF0C\u3001]+/).map((s) => s.trim()).filter(Boolean))].map((id) => ({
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
		ctx.appendNotice(ctx.t("providerProbing", { baseUrl }), "info");
		const res = await discoverProviderModels({
			baseUrl,
			apiKey: resolvedKey,
			discoveryKind: preset.discoveryKind,
		});
		if (res.ok && res.models.length > 0) {
			ctx.appendNotice(ctx.t("providerModelsFound", { n: res.models.length }), "ok");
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
			ctx.appendNotice(ctx.t("providerDiscoverFailed", { error: res.error ?? ctx.t("unknown") }), "warn");
		}
	}

	const fallbackIds =
		existing.length > 0 ? existing.map((m) => m.id) : preset.sampleModels;
	if (preset.piBuiltinId && fallbackIds.length === 0) return [];
	const input = await ctx.overlays.promptTextInput(ctx.t("providerModelsPromptTitle"), {
		subtitle: preset.label,
		initialValue: fallbackIds.join(", "),
		hint: ctx.t("providerModelsPromptHint"),
	});
	if (input === null) return existing;
	return input.trim() ? parseManualModels(input) : [];
}

async function configureGroupFlow(ctx: MenuContext, groupId: string): Promise<void> {
	const group = listProviderGroups().find((g) => g.group === groupId);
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
		const customId = await ctx.overlays.promptTextInput(ctx.t("customProviderIdTitle"), {
			subtitle: ctx.t("customProviderIdSubtitle"),
			initialValue: "custom",
		});
		if (!customId) return;
		id = customId;
		name = customId;
		const proto = await ctx.overlays.selectMenu(
			ctx.t("apiProtocolTitle"),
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
			? ctx.t("apiKeyHintEnv", { envKey: preset.envKey })
			: ctx.t("apiKeyHintRequired")
		: ctx.t("apiKeyHintOptional", { defaultKey: preset.defaultApiKey ?? "none" });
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
	ctx.appendNotice(ctx.t("providerAdded", { name: entry.name }), "ok");
}

async function editProviderFlow(ctx: MenuContext, entry: ConfiguredProvider): Promise<void> {
	const preset = getProviderPreset(entry.presetId);
	const action = await ctx.overlays.selectMenu(
		entry.name,
		[
			{
				value: "key",
				label: ctx.t("settingValueNotice", {
					label: "API Key",
					value: entry.apiKey ? ctx.t("apiKeyConfigured") : ctx.t("apiKeyDefaultEmpty"),
				}),
			},
			{ value: "url", label: ctx.t("settingValueNotice", { label: "Base URL", value: entry.baseUrl }) },
			{ value: "discover", label: ctx.t("providerDiscoverLabel", { n: entry.models.length }) },
			{
				value: "toggle",
				label: ctx.t("settingValueNotice", {
					label: ctx.t("status"),
					value: entry.enabled ? ctx.t("enabled") : ctx.t("disabled"),
				}),
			},
			{ value: "delete", label: c.err(ctx.t("providerDeleteLabel")) },
		],
		{ subtitle: entry.id, width: "80%" },
	);
	if (!action) return;

	const runtime = ctx.getModelRuntime();
	if (action === "delete") {
		removeConfiguredProvider(entry.id);
		if (runtime) await removeProviderFromRuntime(runtime, entry);
		await refreshRuntimeModels(ctx);
		ctx.appendNotice(ctx.t("providerDeleted", { name: entry.name }), "warn");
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
	ctx.appendNotice(ctx.t("providerUpdated", { name: next.name }), "ok");
}

export async function runProviderMenu(ctx: MenuContext): Promise<void> {
	const warned = new Set<string>();
	while (true) {
		const configured = loadConfiguredProviders((message) => {
			if (warned.has(message)) return;
			warned.add(message);
			ctx.appendNotice(message, "warn");
		});
		const groups = listProviderGroups();
		const items: Array<PiSelectItem<string>> = [
			...configured.map((p) => ({
				value: `cfg:${p.id}`,
				label: `${p.enabled ? "●" : "○"} ${p.name}`,
				description: ctx.t("providerModelCountDesc", { baseUrl: p.baseUrl, n: p.models.length }),
			})),
			...groups.map((g) => ({
				value: `grp:${g.group}`,
				label: configured.length > 0 ? `+ ${g.groupLabel}` : g.groupLabel,
				description:
					g.presets.length > 1
						? ctx.t("providerAccessCount", { n: g.presets.length })
						: g.presets[0]?.baseUrl || ctx.t("providerCustom"),
			})),
		];
		const picked = await ctx.overlays.selectMenu(ctx.t("providerMenuTitle"), items, {
			searchable: true,
			maxVisible: 14,
			width: "84%",
		});
		if (!picked) return;
		if (picked.startsWith("grp:")) {
			await configureGroupFlow(ctx, picked.slice(4));
			continue;
		}
		if (picked.startsWith("cfg:")) {
			const id = picked.slice(4);
			const target = configured.find((p) => p.id === id);
			if (target) await editProviderFlow(ctx, target);
		}
	}
}
