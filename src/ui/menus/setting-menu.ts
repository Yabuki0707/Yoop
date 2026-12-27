import { getProjectHooksFile, listAllHooks, loadHooks } from "../../core/hooks.js";
import { getLanguageMeta } from "../../core/i18n.js";
import { getSharedAgentsSkillsDir, getYoopPaths, saveGlobalSettings } from "../../core/paths.js";
import { PERMISSION_TIERS } from "../../core/permissions.js";
import { getProjectThemeFile } from "../../core/project.js";
import type { PermissionTier, ThinkingDisplayMode } from "../../core/types.js";
import { runHooksMenu } from "./hooks-menu.js";
import { runProviderMenu } from "./provider-menu.js";
import type { MenuContext } from "./types.js";

const THINKING_DISPLAY_MODES: readonly ThinkingDisplayMode[] = ["collapsed", "expanded", "hidden"];

export async function runSettingMenu(ctx: MenuContext): Promise<void> {
	while (true) {
		const curLang = getLanguageMeta(ctx.getLang());
		const curThinkDisplay = ctx.globalSettings.thinkingDisplay ?? "collapsed";
		const allHooks = listAllHooks(ctx.getProject()?.root);
		const enabledHooks = allHooks.filter((h) => h.rule.enabled !== false).length;
		const picked = await ctx.overlays.selectMenu(ctx.t("settings"), [
			{ value: "providers", label: "模型厂商与 API 预设 (18 家)" },
			{
				value: "hooks",
				label: `Hooks 生命周期钩子（${enabledHooks}/${allHooks.length}）`,
				description: "/hooks",
			},
			{ value: "ui_lang", label: `${ctx.t("uiLanguage")}：${curLang.nativeName}` },
			{
				value: "default_perm",
				label: `${ctx.t("defaultPerm")}：${ctx.permLabel(ctx.globalSettings.defaultPermission)}`,
			},
			{
				value: "thinking_display",
				label: `${ctx.t("thinkingDisplay")}：${ctx.t(`thinkingDisplay_${curThinkDisplay}`)}`,
				description: "Ctrl+T",
			},
			{
				value: "auto_clean_thinking",
				label: `${ctx.t("autoCleanThinking")}：${ctx.globalSettings.autoCleanThinking ? ctx.t("on") : ctx.t("off")}`,
				description: "/think-clean",
			},
			{
				value: "identity_armor_break",
				label: `${ctx.t("identityArmorBreak")}：${ctx.globalSettings.identityArmorBreak ? ctx.t("on") : ctx.t("off")}`,
				description: "identity.json · armorBreakContent",
			},
			{
				value: "editor",
				label: `${ctx.t("externalEditor")}：${ctx.globalSettings.externalEditor}`,
			},
			{ value: "info", label: ctx.t("paths") },
		]);
		if (!picked) return;

		if (picked === "providers") {
			await runProviderMenu(ctx);
		} else if (picked === "hooks") {
			await runHooksMenu(ctx);
		} else if (picked === "ui_lang") {
			const nextLang = await ctx.overlays.pickLanguage(ctx.t("uiLanguage"), ctx.getLang());
			if (nextLang) {
				ctx.globalSettings.uiLanguage = nextLang;
				saveGlobalSettings(ctx.globalSettings);
				ctx.refreshAutocomplete();
				ctx.renderHeader();
				ctx.updateStatusBar();
			}
		} else if (picked === "default_perm") {
			const next = await ctx.overlays.selectMenu(
				ctx.t("defaultPerm"),
				PERMISSION_TIERS.map((tItem) => ({
					value: tItem.id,
					label: ctx.permLabel(tItem.id),
					description: tItem.description,
				})),
			);
			if (next) {
				ctx.globalSettings.defaultPermission = next as PermissionTier;
				saveGlobalSettings(ctx.globalSettings);
			}
		} else if (picked === "thinking_display") {
			const next = await ctx.overlays.selectMenu(
				ctx.t("thinkingDisplay"),
				THINKING_DISPLAY_MODES.map((m) => ({
					value: m,
					label: `${m === curThinkDisplay ? "● " : "  "}${ctx.t(`thinkingDisplay_${m}`)}`,
				})),
				{ initialIndex: Math.max(0, THINKING_DISPLAY_MODES.indexOf(curThinkDisplay)) },
			);
			if (next) {
				const mode = next as ThinkingDisplayMode;
				ctx.globalSettings.thinkingDisplay = mode;
				saveGlobalSettings(ctx.globalSettings);
				ctx.applyThinkingDisplay?.(mode);
			}
		} else if (picked === "auto_clean_thinking") {
			ctx.globalSettings.autoCleanThinking = !ctx.globalSettings.autoCleanThinking;
			saveGlobalSettings(ctx.globalSettings);
			ctx.appendNotice(
				`${ctx.t("autoCleanThinking")}：${ctx.globalSettings.autoCleanThinking ? ctx.t("on") : ctx.t("off")}`,
				"ok",
			);
		} else if (picked === "identity_armor_break") {
			ctx.globalSettings.identityArmorBreak = !ctx.globalSettings.identityArmorBreak;
			saveGlobalSettings(ctx.globalSettings);
			ctx.appendNotice(
				`${ctx.t("identityArmorBreak")}：${ctx.globalSettings.identityArmorBreak ? ctx.t("on") : ctx.t("off")}`,
				"ok",
			);
		} else if (picked === "editor") {
			const next = await ctx.overlays.promptTextInput(ctx.t("externalEditor"), {
				initialValue: ctx.globalSettings.externalEditor,
			});
			if (next) {
				ctx.globalSettings.externalEditor = next;
				saveGlobalSettings(ctx.globalSettings);
			}
		} else if (picked === "info") {
			const paths = getYoopPaths();
			const project = ctx.getProject();
			const agentHandle = ctx.getAgentHandle();
			const hooks = loadHooks(project?.root);
			await ctx.overlays.showPreview(
				ctx.t("paths"),
				[
					`- ${paths.home}`,
					`- ${paths.mainPromptsDir}`,
					`- ${paths.modulesDir}`,
					`- ${paths.skillsDir}`,
					`- ${getSharedAgentsSkillsDir()} (只读共享)`,
					`- ${paths.tasteFile}`,
					`- ${paths.hooksFile} (全局 Hooks)`,
					`- ${paths.hookScriptsDir} (预置 Hook 脚本目录)`,
					`- ${project ? getProjectHooksFile(project.root) : "-"} (项目 Hooks · 当前已加载 ${hooks.length} 条)`,
					`- ${project?.root ?? "-"}`,
					`- ${project ? getProjectThemeFile(project.root) : "-"}`,
					`- ${agentHandle?.sessionDir ?? "-"}`,
				].join("\n"),
			);
		}
	}
}
