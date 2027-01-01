import { getLanguageMeta } from "../../core/i18n.js";
import { updateGlobalSettings } from "../../core/paths.js";
import { patchProjectConfig } from "../../core/project.js";
import {
	BAN_WORD_TIER_LABELS,
	getBanWordsConfig,
	listPromptModules,
	readModuleDetail,
	resolveEffectiveBanWords,
	saveRawModuleJson,
} from "../../core/prompts.js";
import type { BanWordsAction, BanWordsConfig, BanWordTierMode } from "../../core/types.js";
import type { PiSelectItem } from "../../agent/pi-bridge.js";
import { c, shortPath } from "../theme.js";
import type { MenuContext } from "./types.js";

function setBanWordsOption(ctx: MenuContext, patch: Partial<BanWordsConfig>): void {
	const project = ctx.getProject();
	if (!project) return;
	if (!project.config.moduleOptions || typeof project.config.moduleOptions !== "object") {
		project.config.moduleOptions = {};
	}
	const cur = getBanWordsConfig(project.config.moduleOptions);
	project.config.moduleOptions["hard-ban-words"] = { ...cur, ...patch };
	patchProjectConfig(project.root, { moduleOptions: project.config.moduleOptions });
}

export function toggleModuleId(ctx: MenuContext, modId: string): void {
	const project = ctx.getProject();
	if (!project) return;
	const ps = ctx.getEffectivePromptState();
	const meta = listPromptModules().find((m) => m.id === modId);
	const nextSet = new Set(ps.moduleIds);
	if (nextSet.has(modId)) {
		nextSet.delete(modId);
	} else {
		nextSet.add(modId);
		if (meta?.type === "ban-words-preset" && meta.target) {
			nextSet.add(meta.target);
		}
	}
	project.config.modules = [...nextSet];
	patchProjectConfig(project.root, { modules: project.config.modules });
	ctx.updateStatusBar();
}

export async function openModuleDetail(ctx: MenuContext, modId: string): Promise<void> {
	const project = ctx.getProject();
	if (!project) return;

	while (true) {
		const ps = ctx.getEffectivePromptState();
		const enabled = ps.moduleIds.includes(modId);
		const detail = readModuleDetail(modId, {
			moduleIds: ps.moduleIds,
			moduleOptions: ps.moduleOptions,
			defaultCotLanguage: ps.defaultCotLanguage,
		});
		if (!detail) return;

		const isBanHub = detail.type === "ban-words";
		const isBanPreset = detail.type === "ban-words-preset";
		const banEff = isBanHub ? resolveEffectiveBanWords(ps.moduleIds, ps.moduleOptions) : null;

		const previewLines: string[] = [];
		if (detail.summary) {
			previewLines.push(c.muted(ctx.t("labelPrefix", { label: ctx.t("summary") })) + c.text(detail.summary));
		}
		if (isBanHub && banEff) {
			const sources = banEff.activePresets.map((p) => `${p.label}(${p.count})`);
			if (banEff.customWords.length > 0) sources.push(ctx.t("customSourceTag", { n: banEff.customWords.length }));
			const counts = ctx.t("banCountSummary", { words: banEff.words.length, patterns: banEff.patterns.length });
			previewLines.push(
				c.muted(ctx.t("labelPrefix", { label: ctx.t("banWordsList") })) +
					counts +
					(sources.length > 0 ? `  ${c.subtle(sources.join(" · "))}` : ""),
			);
		} else if (isBanPreset) {
			previewLines.push(
				c.subtle(
					`${ctx.t("readonlyPresetTag")} · ${ctx.t("feedsIntoBanHub")} · ${ctx.t("banCountSummary", { words: detail.words.length, patterns: detail.patterns.length })}`,
				),
			);
		} else {
			const bodyLines = (detail.resolvedContent || detail.content).split(/\r?\n/).filter(Boolean);
			if (bodyLines.length > 0) {
				const snippet = bodyLines.slice(0, 4).join("\n");
				const more = bodyLines.length > 4 ? `\n${c.subtle(`… (+${bodyLines.length - 4})`)}` : "";
				previewLines.push(`${c.muted(ctx.t("labelPrefix", { label: ctx.t("appliedContent") }))}\n${c.subtle(snippet)}${more}`);
			}
		}
		const headerNode = new ctx.tuiLib.Text(previewLines.join("\n\n"), 0, 0);

		const options: Array<PiSelectItem<string>> = [
			{
				value: "toggle",
				label: ctx.t("settingValueNotice", {
					label: ctx.t("status"),
					value: enabled ? `[✓] ${ctx.t("enabled")}` : `[ ] ${ctx.t("disabled")}`,
				}),
			},
		];

		if (isBanHub && banEff) {
			options.push(
				{
					value: "ban_tier_mode",
					label: ctx.t("settingValueNotice", { label: ctx.t("banTierMode"), value: ctx.t(`tier_${banEff.tierMode}`) }),
				},
				{
					value: "ban_action",
					label: ctx.t("settingValueNotice", { label: ctx.t("onWriteAction"), value: ctx.t(`action_${banEff.onWriteAction}`) }),
				},
				{
					value: "ban_inject",
					label: ctx.t("settingValueNotice", {
						label: ctx.t("promptInject"),
						value: banEff.injectInPrompt ? ctx.t("on") : ctx.t("off"),
					}),
				},
				{
					value: "ban_view",
					label: `${ctx.t("banWordsList")} (${banEff.words.length})`,
				},
				{
					value: "ban_edit_custom",
					label: `${ctx.t("editCustomBanWords")} (${banEff.customWords.length})`,
				},
			);
		} else if (isBanPreset) {
			options.push({
				value: "view",
				label: `${ctx.t("banWordsList")} (${detail.words.length})`,
			});
		} else {
			if (modId === "cot-language") {
				const curCode = ps.moduleOptions["cot-language"]?.language ?? ps.defaultCotLanguage;
				options.push({
					value: "cot_lang",
					label: ctx.t("settingValueNotice", { label: ctx.t("cotLanguage"), value: getLanguageMeta(curCode).nativeName }),
				});
			}
			options.push({ value: "view", label: ctx.t("viewFullContent") });
		}

		if (detail.editable) {
			options.push({ value: "edit", label: ctx.t("editFile"), description: shortPath(detail.filePath) });
		}

		const picked = await ctx.overlays.selectMenu(detail.label, options, {
			headerNode,
			subtitle: isBanPreset ? ctx.t("readonlyPresetTag") : enabled ? ctx.t("enabled") : ctx.t("disabled"),
			width: "84%",
			maxHeight: "86%",
		});
		if (!picked) return;

		if (picked === "toggle") {
			toggleModuleId(ctx, modId);
		} else if (picked === "ban_tier_mode" && banEff) {
			const tierPicked = await ctx.overlays.selectMenu(
				ctx.t("banTierMode"),
				[
					{ value: "auto", label: `${banEff.tierMode === "auto" ? "● " : "  "}${ctx.t("tier_auto")}` },
					{ value: "strict", label: `${banEff.tierMode === "strict" ? "● " : "  "}${ctx.t("tier_strict")}` },
					{ value: "repeat", label: `${banEff.tierMode === "repeat" ? "● " : "  "}${ctx.t("tier_repeat")}` },
					{ value: "frequent", label: `${banEff.tierMode === "frequent" ? "● " : "  "}${ctx.t("tier_frequent")}` },
				],
				{ width: "56%" },
			);
			if (tierPicked) setBanWordsOption(ctx, { tierMode: tierPicked as BanWordTierMode });
		} else if (picked === "ban_inject" && banEff) {
			setBanWordsOption(ctx, { injectInPrompt: !banEff.injectInPrompt });
		} else if (picked === "ban_action" && banEff) {
			const actionPicked = await ctx.overlays.selectMenu(
				ctx.t("onWriteAction"),
				[
					{ value: "none", label: `${banEff.onWriteAction === "none" ? "● " : "  "}${ctx.t("action_none")}` },
					{ value: "warn", label: `${banEff.onWriteAction === "warn" ? "● " : "  "}${ctx.t("action_warn")}` },
					{ value: "reject", label: `${banEff.onWriteAction === "reject" ? "● " : "  "}${ctx.t("action_reject")}` },
				],
				{ width: "52%" },
			);
			if (actionPicked) setBanWordsOption(ctx, { onWriteAction: actionPicked as BanWordsAction });
		} else if (picked === "ban_view" && banEff) {
			const lines: string[] = [
				`### ${ctx.t("summary")}`,
				detail.summary || ctx.t("empty"),
				"",
				`### ${ctx.t("banWordsList")}${ctx.t("banWordsDedupCount", { words: banEff.words.length, patterns: banEff.patterns.length })}`,
			];
			if (banEff.words.length > 0) {
				lines.push(
					"",
					...banEff.words.map((w) => {
						const tier = banEff.tierMode === "auto" ? (banEff.wordTiers.get(w) ?? "strict") : banEff.tierMode;
						const src = [...(banEff.wordSources.get(w) ?? [])].join(" + ");
						return `- ${w}  \`${BAN_WORD_TIER_LABELS[tier]} · ${src}\``;
					}),
				);
			} else {
				lines.push("", ctx.t("empty"));
			}
			if (banEff.patterns.length > 0) {
				lines.push(
					"",
					ctx.t("bannedPatternsHeading"),
					...banEff.patterns.map((p) => `- ${p}  \`${[...(banEff.patternSources.get(p) ?? [])].join(" + ")}\``),
				);
			}
			lines.push(
				"",
				`### ${ctx.t("appliedContent")}`,
				banEff.injectInPrompt
					? detail.resolvedContent
					: `(${ctx.t("labelPrefix", { label: ctx.t("promptInject") })}${ctx.t("off")})`,
			);
			await ctx.overlays.showPreview(detail.label, lines.join("\n"));
		} else if (picked === "ban_edit_custom" && banEff) {
			const edited = await ctx.overlays.editTextInlineModal(
				ctx.t("editCustomBanWords"),
				ctx.t("customBanWordsHint"),
				banEff.customWords.join("\n"),
			);
			if (edited !== null) {
				const parsed = [...new Set(edited.split(/[\r\n,\uFF0C\u3001]+/).map((s) => s.trim()).filter(Boolean))];
				setBanWordsOption(ctx, { customWords: parsed });
				ctx.appendNotice(`${ctx.t("saved")} (${parsed.length})`, "ok");
			}
		} else if (picked === "cot_lang") {
			const curCode = ps.moduleOptions["cot-language"]?.language ?? ps.defaultCotLanguage;
			const pickedLang = await ctx.overlays.pickLanguage(ctx.t("cotLanguage"), curCode);
			if (pickedLang) {
				if (!project.config.moduleOptions || typeof project.config.moduleOptions !== "object") {
					project.config.moduleOptions = {};
				}
				project.config.moduleOptions["cot-language"] = { language: pickedLang };
				patchProjectConfig(project.root, { moduleOptions: project.config.moduleOptions });
				ctx.globalSettings.defaultCotLanguage = pickedLang;
				updateGlobalSettings({ defaultCotLanguage: pickedLang });
			}
		} else if (picked === "view") {
			const fullMd = [
				`### ${ctx.t("summary")}`,
				detail.summary || ctx.t("empty"),
				"",
				`### ${isBanPreset ? ctx.t("banWordsList") : ctx.t("appliedContent")}`,
				detail.resolvedContent || ctx.t("empty"),
			].join("\n");
			await ctx.overlays.showPreview(detail.label, fullMd);
		} else if (picked === "edit") {
			await ctx.overlays.editPromptFileInteractive(detail.label, detail.filePath, detail.raw, (next) => {
				try {
					saveRawModuleJson(modId, next);
					return true;
				} catch (err) {
					ctx.appendNotice(ctx.t("jsonInvalid", { error: err instanceof Error ? err.message : String(err) }), "err");
					return false;
				}
			});
		}
	}
}
