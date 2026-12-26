import fs from "node:fs";
import { saveGlobalSettings } from "../../core/paths.js";
import { listSkills, readSkillContent } from "../../core/skills.js";
import type { SkillRecord, SkillSource } from "../../core/types.js";
import type { MenuContext } from "./types.js";

function sourceTag(source: SkillSource): string {
	if (source === "project") return "[项目]";
	if (source === "shared") return "[共享·只读]";
	return "[全局]";
}

export function buildSkillInvocationPrompt(skill: SkillRecord, args?: string | undefined): string {
	const extra = args?.trim();
	const base = `请先使用 read 工具读取技能文档 \`${skill.filePath}\`，然后严格按照「${skill.name}」技能说明执行。`;
	return extra ? `${base}\n\n用户需求：${extra}` : base;
}

function toggleSkillDisabled(ctx: MenuContext, skillName: string): boolean {
	const current = new Set(ctx.globalSettings.disabledSkills ?? []);
	const wasDisabled = current.has(skillName);
	if (wasDisabled) current.delete(skillName);
	else current.add(skillName);
	ctx.globalSettings.disabledSkills = [...current].sort();
	saveGlobalSettings(ctx.globalSettings);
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
				label: `${ctx.t("status")}：${isEnabled ? ctx.t("enabled") : ctx.t("disabled")}`,
				description: isEnabled ? "按 Enter 禁用" : "按 Enter 启用",
			},
			{
				value: "invoke",
				label: "▶ 立即调用此 Skill",
				description: `也可用 /skill:${skill.name} [任务]`,
			},
			{
				value: "view",
				label: "查看 SKILL.md",
				description: skill.filePath,
			},
			...(skill.readOnly
				? []
				: [{ value: "edit", label: ctx.t("editFile"), description: skill.filePath }]),
		];

		const action = await ctx.overlays.selectMenu(`${skill.name} ${sourceTag(skill.source)}`, items, {
			subtitle: skill.description || skill.filePath,
			width: "78%",
		});
		if (!action) return false;

		if (action === "toggle") {
			const nowOn = toggleSkillDisabled(ctx, skill.name);
			ctx.appendNotice(`Skill「${skill.name}」已${nowOn ? "启用" : "禁用"}`, "ok");
			continue;
		}
		if (action === "invoke") {
			const task = await ctx.overlays.promptTextInput(`调用 ${skill.name}（可选任务说明）`, {
				subtitle: "留空直接按技能说明启动，或输入具体问题/关键词",
			});
			if (task === null) continue;
			await onInvokeSkill(buildSkillInvocationPrompt(skill, task));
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
			ctx.appendNotice("未发现任何 Skill（可放至 ~/.yoop/skills/、.yoop/skills/ 或 ~/.agents/skills/）", "warn");
			return;
		}
		const disabledSet = new Set(ctx.globalSettings.disabledSkills ?? []);
		const items = skills.map((s) => ({
			value: s.name,
			label: `${disabledSet.has(s.name) ? "[ ]" : "[✓]"} ${s.name} ${sourceTag(s.source)}`,
			description: s.description || s.filePath,
		}));

		const picked = await ctx.overlays.selectMenu(ctx.t("cmd_skills"), items, {
			subtitle: `共 ${skills.length} 个（项目 > ~/.yoop/skills > ~/.agents/skills）`,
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
			ctx.appendNotice(`Skill「${name}」已${nowOn ? "启用" : "禁用"}`, "ok");
			continue;
		}

		const target = skills.find((s) => s.name === picked);
		if (!target) continue;
		const invoked = await openSkillDetail(ctx, target, onInvokeSkill);
		if (invoked) return;
	}
}
