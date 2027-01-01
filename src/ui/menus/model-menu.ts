import { formatModelLabel } from "../../core/model-slots.js";
import { updateGlobalSettings } from "../../core/paths.js";
import { importFromPiAgent } from "../../core/pi-import.js";
import { PERMISSION_TIERS } from "../../core/permissions.js";
import { getModelSizeHint } from "../../core/prompts.js";
import type { ModelRef, PermissionTier, ThinkingLevel } from "../../core/types.js";
import { runProviderMenu } from "./provider-menu.js";
import type { MenuContext } from "./types.js";

const THINKING_LEVELS: readonly ThinkingLevel[] = ["off", "minimal", "low", "medium", "high", "xhigh"];

async function pickModelItem(
	ctx: MenuContext,
	title: string,
	subtitle: string,
	models: readonly ModelRef[],
	extraFirst?: { value: string; label: string; description: string },
): Promise<string | null> {
	const items = [
		...(extraFirst ? [extraFirst] : []),
		...models.map((m) => ({
			value: `${m.provider}\0${m.id}`,
			label: m.id,
			description: m.provider,
		})),
	];
	return await ctx.overlays.selectMenu(title, items, {
		subtitle,
		searchable: true,
		maxVisible: 12,
	});
}

function findPickedModel(models: readonly ModelRef[], picked: string): ModelRef | undefined {
	const [provider, id] = picked.split("\0");
	if (!provider || !id) return undefined;
	return models.find((m) => m.provider === provider && m.id === id);
}

export async function runModelMenu(ctx: MenuContext): Promise<void> {
	const modelRuntime = ctx.getModelRuntime();
	const agentHandle = ctx.getAgentHandle();
	if (!modelRuntime || !agentHandle) {
		ctx.appendNotice(ctx.t("modelNotReady"), "err");
		return;
	}

	let lastIdx = 0;
	while (true) {
		const models = [...(await modelRuntime.getAvailable())];
		ctx.setAvailableModels(models);
		if (models.length === 0) {
			await runProviderMenu(ctx);
			return;
		}

		const curMain = agentHandle.session.model;
		const mainDesc = curMain ? formatModelLabel(curMain.provider, curMain.id) : ctx.t("noModel");
		const subDesc = ctx.globalSettings.subagentModel
			? formatModelLabel(ctx.globalSettings.subagentProvider, ctx.globalSettings.subagentModel)
			: ctx.t("followMainAgent");
		const fbDesc = ctx.globalSettings.fallbackModel
			? formatModelLabel(ctx.globalSettings.fallbackProvider, ctx.globalSettings.fallbackModel)
			: ctx.t("notSet");

		const slotItems = [
			{ value: "main", label: ctx.t("mainModelLabel"), description: mainDesc },
			{ value: "subagent", label: ctx.t("defaultSubagentModelLabel"), description: subDesc },
			{ value: "fallback", label: ctx.t("fallbackModelLabel"), description: fbDesc },
			{ value: "import-pi", label: ctx.t("importPiLabel"), description: ctx.t("importPiDesc") },
			{ value: "providers", label: ctx.t("manageProvidersLabel"), description: ctx.t("manageProvidersDesc") },
		];

		const slot = await ctx.overlays.selectMenu(ctx.t("model"), slotItems, {
			subtitle: ctx.t("currentMainModelSubtitle", { model: mainDesc }),
			initialIndex: lastIdx,
		});
		if (!slot) return;
		lastIdx = Math.max(0, slotItems.findIndex((i) => i.value === slot));

		if (slot === "providers") {
			await runProviderMenu(ctx);
			continue;
		}

		if (slot === "import-pi") {
			const res = importFromPiAgent();
			for (const warning of res.warnings) ctx.appendNotice(warning, "warn");
			const added = res.authAdded.length + res.modelsAdded.length;
			const skipped = res.authSkipped.length + res.modelsSkipped.length;
			if (added > 0) {
				const skippedPart = skipped > 0 ? ctx.t("piImportSkippedSuffix", { n: skipped }) : "";
				ctx.appendNotice(
					ctx.t("piImportSuccess", { auth: res.authAdded.length, models: res.modelsAdded.length, skipped: skippedPart }),
					"ok",
				);
				try {
					await modelRuntime.refresh?.({ allowNetwork: false });
				} catch (err) {
					ctx.appendNotice(ctx.t("runtimeRefreshFailed", { error: err instanceof Error ? err.message : String(err) }), "warn");
				}
				ctx.setAvailableModels([...(await modelRuntime.getAvailable())]);
				ctx.updateStatusBar();
			} else if (skipped > 0) {
				ctx.appendNotice(ctx.t("piImportAllExist", { n: skipped }), "info");
			}
			continue;
		}

		if (slot === "main") {
			const picked = await pickModelItem(ctx, ctx.t("pickMainModelTitle"), mainDesc, models);
			if (!picked) continue;
			const target = findPickedModel(models, picked);
			if (!target) continue;
			await agentHandle.session.setModel(target);
			ctx.globalSettings.defaultProvider = target.provider;
			ctx.globalSettings.defaultModel = target.id;
			updateGlobalSettings({ defaultProvider: target.provider, defaultModel: target.id });
			ctx.appendNotice(ctx.t("mainModelNotice", { provider: target.provider, id: target.id }), "ok");
			const hint = getModelSizeHint(target);
			if (hint) ctx.appendNotice(hint, "warn");
			ctx.updateStatusBar();
			continue;
		}

		if (slot === "subagent") {
			const picked = await pickModelItem(ctx, ctx.t("pickSubagentModelTitle"), subDesc, models, {
				value: "__follow__",
				label: ctx.t("followMainAgentOption"),
				description: ctx.t("followMainAgentDesc"),
			});
			if (!picked) continue;
			if (picked === "__follow__") {
				ctx.globalSettings.subagentProvider = undefined;
				ctx.globalSettings.subagentModel = undefined;
				updateGlobalSettings({ subagentProvider: undefined, subagentModel: undefined });
				ctx.appendNotice(ctx.t("subagentFollowNotice"), "ok");
				continue;
			}
			const target = findPickedModel(models, picked);
			if (!target) continue;
			ctx.globalSettings.subagentProvider = target.provider;
			ctx.globalSettings.subagentModel = target.id;
			updateGlobalSettings({ subagentProvider: target.provider, subagentModel: target.id });
			ctx.appendNotice(ctx.t("subagentModelNotice", { provider: target.provider, id: target.id }), "ok");
			continue;
		}

		if (slot === "fallback") {
			const picked = await pickModelItem(ctx, ctx.t("pickFallbackModelTitle"), fbDesc, models, {
				value: "__clear__",
				label: ctx.t("clearFallbackOption"),
				description: ctx.t("clearFallbackDesc"),
			});
			if (!picked) continue;
			if (picked === "__clear__") {
				ctx.globalSettings.fallbackProvider = undefined;
				ctx.globalSettings.fallbackModel = undefined;
				updateGlobalSettings({ fallbackProvider: undefined, fallbackModel: undefined });
				ctx.appendNotice(ctx.t("fallbackClearedNotice"), "ok");
				continue;
			}
			const target = findPickedModel(models, picked);
			if (!target) continue;
			ctx.globalSettings.fallbackProvider = target.provider;
			ctx.globalSettings.fallbackModel = target.id;
			updateGlobalSettings({ fallbackProvider: target.provider, fallbackModel: target.id });
			ctx.appendNotice(ctx.t("fallbackModelNotice", { provider: target.provider, id: target.id }), "ok");
		}
	}
}

export async function runThinkingMenu(ctx: MenuContext): Promise<void> {
	const agentHandle = ctx.getAgentHandle();
	if (!agentHandle) {
		ctx.appendNotice(ctx.t("modelNotReady"), "err");
		return;
	}
	const cur = agentHandle.session.thinkingLevel ?? "medium";
	const curIdx = Math.max(0, THINKING_LEVELS.indexOf(cur));
	const picked = await ctx.overlays.selectMenu(
		ctx.t("thinkingLevel"),
		THINKING_LEVELS.map((l) => ({ value: l, label: `${l === cur ? "● " : "  "}${l}` })),
		{
			subtitle: agentHandle.session.model?.id ?? "",
			initialIndex: curIdx,
			width: "48%",
		},
	);
	if (!picked) return;
	const level = picked as ThinkingLevel;
	agentHandle.session.setThinkingLevel(level);
	ctx.globalSettings.defaultThinkingLevel = level;
	updateGlobalSettings({ defaultThinkingLevel: level });
	ctx.appendNotice(ctx.t("settingValueNotice", { label: ctx.t("thinkingLevel"), value: level }), "ok");
	ctx.updateStatusBar();
}

export async function runModeMenu(ctx: MenuContext): Promise<void> {
	const project = ctx.getProject();
	if (!project) return;
	const curTier = ctx.getEffectivePermissionState().tier;
	const items = PERMISSION_TIERS.map((tItem) => ({
		value: tItem.id,
		label: `${tItem.id === curTier ? "● " : "  "}${ctx.permLabel(tItem.id)}`,
		description: ctx.t(`permDesc_${tItem.id}`),
	}));
	const picked = await ctx.overlays.selectMenu(ctx.t("permission"), items, {
		subtitle: project.config.name,
	});
	if (!picked) return;
	const tier = picked as PermissionTier;
	ctx.globalSettings.defaultPermission = tier;
	updateGlobalSettings({ defaultPermission: tier });
	ctx.getAgentHandle()?.syncTools();
	ctx.appendNotice(ctx.t("settingValueNotice", { label: ctx.t("permission"), value: ctx.permLabel(tier) }), "ok");
	ctx.updateStatusBar();
}
