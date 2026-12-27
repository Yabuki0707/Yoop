import fs from "node:fs";
import { getLanguageMeta } from "../../core/i18n.js";
import { getYoopPaths } from "../../core/paths.js";
import { getProjectThemeFile, saveProjectConfig, saveProjectTheme } from "../../core/project.js";
import {
	composeSystemPrompt,
	ensureDefaultPromptFiles,
	listMainPrompts,
	listPromptModules,
	readTastePrompt,
	resolveEffectiveBanWords,
	saveRawCraftBasePrompt,
	saveRawIdentityPrompt,
	saveRawSubagentIdentityPrompt,
	saveTastePrompt,
} from "../../core/prompts.js";
import { openModuleDetail, toggleModuleId } from "./module-detail-menu.js";
import type { MenuContext } from "./types.js";

export async function runPromptMenu(ctx: MenuContext): Promise<void> {
	const project = ctx.getProject();
	if (!project) return;

	while (true) {
		const ps = ctx.getEffectivePromptState();
		const mainList = listMainPrompts();
		const mainLabel = mainList.find((m) => m.id === ps.mainPromptId)?.label ?? ps.mainPromptId;
		const baseUsers = mainList.filter((m) => m.useBase).map((m) => m.label);
		const baseScope = baseUsers.length > 0 ? baseUsers.join(" / ") : ctx.t("empty");
		const action = await ctx.overlays.selectMenu(ctx.t("prompt"), [
			{ value: "identity", label: ctx.t("identityPrompt"), description: ctx.t("globalTag") },
			{ value: "subagent_identity", label: ctx.t("subagentIdentityPrompt"), description: ctx.t("globalTag") },
			{ value: "base", label: ctx.t("basePrompt"), description: baseScope },
			{ value: "main", label: `${ctx.t("mainPreset")}：${mainLabel}` },
			{ value: "modules", label: `${ctx.t("modules")}：${ps.moduleIds.length}` },
			{ value: "taste", label: ctx.t("tastePrompt"), description: ctx.t("globalTag") },
			{ value: "theme", label: ctx.t("themePrompt"), description: project.config.name },
			{ value: "preview", label: ctx.t("preview") },
		]);
		if (!action) return;

		if (action === "identity" || action === "subagent_identity" || action === "base") {
			ensureDefaultPromptFiles();
			const filePath =
				action === "identity"
					? getYoopPaths().identityPromptFile
					: action === "subagent_identity"
						? getYoopPaths().subagentIdentityPromptFile
						: getYoopPaths().craftBasePromptFile;
			const titleKey =
				action === "identity"
					? "identityPrompt"
					: action === "subagent_identity"
						? "subagentIdentityPrompt"
						: "basePrompt";
			const cur = fs.existsSync(filePath) ? fs.readFileSync(filePath, "utf8") : "";
			await ctx.overlays.editPromptFileInteractive(
				ctx.t(titleKey),
				filePath,
				cur,
				(next) => {
					try {
						if (action === "identity") saveRawIdentityPrompt(next);
						else if (action === "subagent_identity") saveRawSubagentIdentityPrompt(next);
						else saveRawCraftBasePrompt(next);
						return true;
					} catch (err) {
						ctx.appendNotice(`JSON 无效：${err instanceof Error ? err.message : String(err)}`, "err");
						return false;
					}
				},
			);
		} else if (action === "main") {
			const curIdx = Math.max(0, mainList.findIndex((m) => m.id === ps.mainPromptId));
			const picked = await ctx.overlays.selectMenu(
				ctx.t("mainPreset"),
				mainList.map((m) => ({
					value: m.id,
					label: `${m.id === ps.mainPromptId ? "● " : "  "}${m.label}${m.useBase ? " [+基座]" : ""}`,
					description: m.description,
				})),
				{ initialIndex: curIdx },
			);
			if (picked) {
				project.config.mainPrompt = picked;
				saveProjectConfig(project.root, project.config);
				ctx.updateStatusBar();
			}
		} else if (action === "modules") {
			let cursorIndex = 0;
			while (true) {
				const curPs = ctx.getEffectivePromptState();
				const mods = listPromptModules();
				const curSet = new Set(curPs.moduleIds);
				const items = mods.map((m) => {
					let extra = "";
					if (m.id === "cot-language") {
						const code = curPs.moduleOptions["cot-language"]?.language ?? curPs.defaultCotLanguage;
						extra = ` · ${getLanguageMeta(code).nativeName}`;
					} else if (m.type === "ban-words") {
						const eff = resolveEffectiveBanWords(curPs.moduleIds, curPs.moduleOptions);
						extra = ` · ${eff.words.length}词 · ${ctx.t(`tier_${eff.tierMode}`)} · ${ctx.t(`action_${eff.onWriteAction}`)}`;
					} else if (m.type === "ban-words-preset") {
						extra = ` · ${m.words.length}词`;
					}
					return {
						value: m.id,
						label: `${curSet.has(m.id) ? "[✓]" : "[ ]"} ${m.label}${extra}`,
						description: m.summary || m.description,
					};
				});
				const picked = await ctx.overlays.selectMenu(ctx.t("modules"), items, {
					initialIndex: Math.min(cursorIndex, Math.max(0, items.length - 1)),
					footerHint: ctx.t("hintModules"),
					width: "84%",
					onKey: (data, selectList) => {
						const sel = selectList.getSelectedItem();
						if (sel) {
							const idx = items.findIndex((it) => it.value === sel.value);
							if (idx >= 0) cursorIndex = idx;
						}
						if (ctx.tuiLib.matchesKey(data, ctx.tuiLib.Key.space)) {
							if (!sel) return { consume: true };
							const idx = mods.findIndex((m) => m.id === sel.value);
							if (idx >= 0) cursorIndex = idx;
							return { finish: `__toggle__:${sel.value}` };
						}
						return undefined;
					},
				});
				if (!picked) break;
				if (picked.startsWith("__toggle__:")) {
					const toggleId = picked.slice("__toggle__:".length);
					const idx = mods.findIndex((m) => m.id === toggleId);
					if (idx >= 0) cursorIndex = idx;
					toggleModuleId(ctx, toggleId);
					continue;
				}
				const idx = mods.findIndex((m) => m.id === picked);
				if (idx >= 0) cursorIndex = idx;
				await openModuleDetail(ctx, picked);
			}
		} else if (action === "taste") {
			const cur = readTastePrompt();
			await ctx.overlays.editPromptFileInteractive(
				ctx.t("tastePrompt"),
				getYoopPaths().tasteFile,
				cur,
				saveTastePrompt,
			);
		} else if (action === "theme") {
			const themeFile = getProjectThemeFile(project.root);
			const cur = fs.existsSync(themeFile) ? fs.readFileSync(themeFile, "utf8") : "";
			await ctx.overlays.editPromptFileInteractive(ctx.t("themePrompt"), themeFile, cur, (next) => {
				saveProjectTheme(project.root, next);
				project.theme = next;
			});
		} else if (action === "preview") {
			const nextPs = ctx.getEffectivePromptState();
			const composed = composeSystemPrompt({
				mainPromptId: nextPs.mainPromptId,
				moduleIds: nextPs.moduleIds,
				moduleOptions: nextPs.moduleOptions,
				defaultCotLanguage: nextPs.defaultCotLanguage,
				themeText: nextPs.themeText,
				projectRoot: project.root,
				identityArmorBreak: nextPs.identityArmorBreak,
			});
			await ctx.overlays.showPreview(ctx.t("systemPrompt"), composed);
		}
	}
}
