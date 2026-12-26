import { saveGlobalSettings } from "../../core/paths.js";
import { PERMISSION_TIERS } from "../../core/permissions.js";
import { saveProjectConfig } from "../../core/project.js";
import { getModelSizeHint } from "../../core/prompts.js";
import type { PermissionTier, ThinkingLevel } from "../../core/types.js";
import { runProviderMenu } from "./provider-menu.js";
import type { MenuContext } from "./types.js";

const THINKING_LEVELS: readonly ThinkingLevel[] = ["off", "minimal", "low", "medium", "high", "xhigh"];

export async function runModelMenu(ctx: MenuContext): Promise<void> {
	const modelRuntime = ctx.getModelRuntime();
	const agentHandle = ctx.getAgentHandle();
	if (!modelRuntime || !agentHandle) {
		ctx.appendNotice(ctx.t("modelNotReady"), "err");
		return;
	}
	const models = [...(await modelRuntime.getAvailable())];
	ctx.setAvailableModels(models);

	const items = [
		{ value: "__providers__", label: "⚙ 管理厂商 / API 预设 (18 家)", description: "添加密钥 / 订阅 / 本地 / 网关" },
		...models.map((m) => ({
			value: `${m.provider}\0${m.id}`,
			label: m.id,
			description: m.provider,
		})),
	];
	if (models.length === 0) {
		await runProviderMenu(ctx);
		return;
	}
	const cur = agentHandle.session.model;
	const picked = await ctx.overlays.selectMenu(ctx.t("model"), items, {
		subtitle: cur ? `${cur.provider}/${cur.id}` : "",
		searchable: true,
		maxVisible: 12,
	});
	if (!picked) return;
	if (picked === "__providers__") {
		await runProviderMenu(ctx);
		return;
	}
	const [provider, id] = picked.split("\0");
	if (!provider || !id) return;
	const target = models.find((m) => m.provider === provider && m.id === id);
	if (!target) return;

	await agentHandle.session.setModel(target);
	ctx.globalSettings.defaultProvider = provider;
	ctx.globalSettings.defaultModel = id;
	saveGlobalSettings(ctx.globalSettings);

	ctx.appendNotice(`${ctx.t("model")}：${provider}/${id}`, "ok");
	const hint = getModelSizeHint(target);
	if (hint) ctx.appendNotice(hint, "warn");
	ctx.updateStatusBar();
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
