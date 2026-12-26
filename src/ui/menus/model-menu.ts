import { formatModelLabel } from "../../core/model-slots.js";
import { saveGlobalSettings } from "../../core/paths.js";
import { PERMISSION_TIERS } from "../../core/permissions.js";
import { saveProjectConfig } from "../../core/project.js";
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
			: "跟随主 Agent";
		const fbDesc = ctx.globalSettings.fallbackModel
			? formatModelLabel(ctx.globalSettings.fallbackProvider, ctx.globalSettings.fallbackModel)
			: "未设置";

		const slotItems = [
			{ value: "main", label: "主 Agent 模型", description: mainDesc },
			{ value: "subagent", label: "默认子代理模型", description: subDesc },
			{ value: "fallback", label: "备用模型（接力 / 防卡审）", description: fbDesc },
			{ value: "providers", label: "⚙ 管理厂商 / API 预设 (18 家)", description: "添加密钥 / 订阅 / 本地 / 网关" },
		];

		const slot = await ctx.overlays.selectMenu(ctx.t("model"), slotItems, {
			subtitle: `当前主模型：${mainDesc}`,
			initialIndex: lastIdx,
		});
		if (!slot) return;
		lastIdx = Math.max(0, slotItems.findIndex((i) => i.value === slot));

		if (slot === "providers") {
			await runProviderMenu(ctx);
			continue;
		}

		if (slot === "main") {
			const picked = await pickModelItem(ctx, "选择主 Agent 模型", mainDesc, models);
			if (!picked) continue;
			const target = findPickedModel(models, picked);
			if (!target) continue;
			await agentHandle.session.setModel(target);
			ctx.globalSettings.defaultProvider = target.provider;
			ctx.globalSettings.defaultModel = target.id;
			saveGlobalSettings(ctx.globalSettings);
			ctx.appendNotice(`主 Agent 模型：${target.provider}/${target.id}`, "ok");
			const hint = getModelSizeHint(target);
			if (hint) ctx.appendNotice(hint, "warn");
			ctx.updateStatusBar();
			continue;
		}

		if (slot === "subagent") {
			const picked = await pickModelItem(ctx, "选择默认子代理模型", subDesc, models, {
				value: "__follow__",
				label: "↺ 跟随主 Agent",
				description: "清除独立设置，始终与主 Agent 一致",
			});
			if (!picked) continue;
			if (picked === "__follow__") {
				ctx.globalSettings.subagentProvider = undefined;
				ctx.globalSettings.subagentModel = undefined;
				saveGlobalSettings(ctx.globalSettings);
				ctx.appendNotice("默认子代理模型：跟随主 Agent", "ok");
				continue;
			}
			const target = findPickedModel(models, picked);
			if (!target) continue;
			ctx.globalSettings.subagentProvider = target.provider;
			ctx.globalSettings.subagentModel = target.id;
			saveGlobalSettings(ctx.globalSettings);
			ctx.appendNotice(`默认子代理模型：${target.provider}/${target.id}`, "ok");
			continue;
		}

		if (slot === "fallback") {
			const picked = await pickModelItem(ctx, "选择备用模型（/retry fallback）", fbDesc, models, {
				value: "__clear__",
				label: "✕ 清除备用模型",
				description: "停用备用模型接力",
			});
			if (!picked) continue;
			if (picked === "__clear__") {
				ctx.globalSettings.fallbackProvider = undefined;
				ctx.globalSettings.fallbackModel = undefined;
				saveGlobalSettings(ctx.globalSettings);
				ctx.appendNotice("已清除备用模型", "ok");
				continue;
			}
			const target = findPickedModel(models, picked);
			if (!target) continue;
			ctx.globalSettings.fallbackProvider = target.provider;
			ctx.globalSettings.fallbackModel = target.id;
			saveGlobalSettings(ctx.globalSettings);
			ctx.appendNotice(`备用模型：${target.provider}/${target.id}`, "ok");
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
	saveGlobalSettings(ctx.globalSettings);
	ctx.appendNotice(`${ctx.t("thinkingLevel")}：${level}`, "ok");
	ctx.updateStatusBar();
}

export async function runModeMenu(ctx: MenuContext): Promise<void> {
	const project = ctx.getProject();
	if (!project) return;
	const curTier = ctx.getEffectivePermissionState().tier;
	const items = PERMISSION_TIERS.map((tItem) => ({
		value: tItem.id,
		label: `${tItem.id === curTier ? "● " : "  "}${ctx.permLabel(tItem.id)}`,
		description: tItem.description,
	}));
	const picked = await ctx.overlays.selectMenu(ctx.t("permission"), items, {
		subtitle: project.config.name,
	});
	if (!picked) return;
	const tier = picked as PermissionTier;
	project.config.permission = tier;
	saveProjectConfig(project.root, project.config);
	ctx.getAgentHandle()?.syncTools();
	ctx.appendNotice(`${ctx.t("permission")}：${ctx.permLabel(tier)}`, "ok");
	ctx.updateStatusBar();
}
