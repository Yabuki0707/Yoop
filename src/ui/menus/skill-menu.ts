import fs from "node:fs";
import type { TranslateFn } from "../../core/i18n.js";
import { updateGlobalSettings } from "../../core/paths.js";
import { listSkills, readSkillContent } from "../../core/skills.js";
import type { SkillRecord, SkillSource } from "../../core/types.js";
import type { MenuContext } from "./types.js";

function sourceTag(t: TranslateFn, source: SkillSource): string {
	if (source === "project") return t("skillSourceProject");
	if (source === "shared") return t("skillSourceShared");
	return t("skillSourceGlobal");
}

export function buildSkillInvocationPrompt(skill: SkillRecord, args: string | undefined, t: TranslateFn): string {
	const base = t("skillInvokePrompt", { path: skill.filePath, name: skill.name });
	const extra = args?.trim();
	return extra ? `${base}\n\n${t("skillInvokeUserTask", { task: extra })}` : base;
}

function toggleSkillDisabled(ctx: MenuContext, skillName: string): boolean {
	const current = new Set(ctx.globalSettings.disabledSkills ?? []);
	const wasDisabled = current.has(skillName);
	if (wasDisabled) current.delete(skillName);
	else current.add(skillName);
	ctx.globalSettings.disabledSkills = [...current].sort();
	updateGlobalSettings({ disabledSkills: ctx.globalSettings.disabledSkills });
	return wasDisabled; // returns true if now enabled
}

async function openSkillDetail(
	ctx: MenuContext,
	skill: SkillRecord,
	onInvokeSkill: (promptText: string) => Promise<void>,
): Promise<boolean> {
	while (true) {
		const isEnabled = !(ctx.globalSettings.disabledSkills ?? []).includes(skill.name);
		const items = [
			{
				value: "toggle",
				label: ctx.t("settingValueNotice", {
					label: ctx.t("status"),
					value: isEnabled ? ctx.t("enabled") : ctx.t("disabled"),
				}),
				description: isEnabled ? ctx.t("skillToggleDescDisable") : ctx.t("skillToggleDescEnable"),
			},
			{
				value: "invoke",
				label: ctx.t("skillInvokeLabel"),
				description: ctx.t("skillInvokeDesc", { name: skill.name }),
			},
			{
				value: "view",
				label: ctx.t("skillViewLabel"),
				description: skill.filePath,
			},
			...(skill.readOnly
				? []
				: [{ value: "edit", label: ctx.t("editFile"), description: skill.filePath }]),
		];

		const action = await ctx.overlays.selectMenu(`${skill.name} ${sourceTag((k, v) => ctx.t(k, v), skill.source)}`, items, {
			subtitle: skill.description || skill.filePath,
			width: "78%",
		});
		if (!action) return false;

		if (action === "toggle") {
			const nowOn = toggleSkillDisabled(ctx, skill.name);
			ctx.appendNotice(ctx.t(nowOn ? "skillEnabledNotice" : "skillDisabledNotice", { name: skill.name }), "ok");
			continue;
		}
		if (action === "invoke") {
			const task = await ctx.overlays.promptTextInput(ctx.t("skillInvokePromptTitle", { name: skill.name }), {
				subtitle: ctx.t("skillInvokePromptSubtitle"),
			});
			if (task === null) continue;
			await onInvokeSkill(buildSkillInvocationPrompt(skill, task, (k, v) => ctx.t(k, v)));
			return true;
		}
		if (action === "view") {
			await ctx.overlays.showPreview(`${skill.name} · SKILL.md`, readSkillContent(skill) || ctx.t("empty"));
			continue;
		}
		if (action === "edit" && !skill.readOnly) {
			const cur = readSkillContent(skill);
			await ctx.overlays.editPromptFileInteractive(skill.name, skill.filePath, cur, (next) => {
				fs.writeFileSync(skill.filePath, next, "utf8");
			});
		}
	}
}

export async function runSkillMenu(
	ctx: MenuContext,
	onInvokeSkill: (promptText: string) => Promise<void>,
): Promise<void> {
	let cursorIndex = 0;
	while (true) {
		const skills = listSkills(ctx.getProject()?.root);
		if (skills.length === 0) {
			ctx.appendNotice(ctx.t("skillNoneFound"), "warn");
			return;
		}
		const disabledSet = new Set(ctx.globalSettings.disabledSkills ?? []);
		const items = skills.map((s) => ({
			value: s.name,
			label: `${disabledSet.has(s.name) ? "[ ]" : "[✓]"} ${s.name} ${sourceTag((k, v) => ctx.t(k, v), s.source)}`,
			description: s.description || s.filePath,
		}));

		const picked = await ctx.overlays.selectMenu(ctx.t("cmd_skills"), items, {
			subtitle: ctx.t("skillMenuSubtitle", { count: skills.length }),
			initialIndex: Math.min(cursorIndex, Math.max(0, items.length - 1)),
			footerHint: ctx.t("hintModules"),
			searchable: true,
			maxVisible: 12,
			width: "86%",
			onKey: (data, selectList) => {
				const sel = selectList.getSelectedItem();
				if (sel) {
					const idx = items.findIndex((it) => it.value === sel.value);
					if (idx >= 0) cursorIndex = idx;
				}
				if (ctx.tuiLib.matchesKey(data, ctx.tuiLib.Key.space)) {
					if (!sel) return { consume: true };
					return { finish: `__toggle__:${sel.value}` };
				}
				return undefined;
			},
		});
		if (!picked) return;

		if (picked.startsWith("__toggle__:")) {
			const name = picked.slice("__toggle__:".length);
			const idx = skills.findIndex((s) => s.name === name);
			if (idx >= 0) cursorIndex = idx;
			const nowOn = toggleSkillDisabled(ctx, name);
			ctx.appendNotice(ctx.t(nowOn ? "skillEnabledNotice" : "skillDisabledNotice", { name }), "ok");
			continue;
		}

		const target = skills.find((s) => s.name === picked);
		if (!target) continue;
		const invoked = await openSkillDetail(ctx, target, onInvokeSkill);
		if (invoked) return;
	}
}
