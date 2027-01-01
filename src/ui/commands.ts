import { buildExternalAgentPrompt } from "../core/agent-guide.js";
import type { TranslateFn } from "../core/i18n.js";
import { listSkills } from "../core/skills.js";
import { runAgentsMenu } from "./menus/agents-menu.js";
import { runHooksMenu } from "./menus/hooks-menu.js";
import { runModeMenu, runModelMenu, runThinkingMenu } from "./menus/model-menu.js";
import { pickOrCreateProject } from "./menus/project-menu.js";
import { runPromptMenu } from "./menus/prompt-menu.js";
import { runBranchMenu, runBtwAction, runResumeMenu } from "./menus/session-menu.js";
import { runSettingMenu } from "./menus/setting-menu.js";
import { buildSkillInvocationPrompt, runSkillMenu } from "./menus/skill-menu.js";
import { runUndoMenu } from "./menus/undo-menu.js";
import type { MenuContext } from "./menus/types.js";

export const SLASH_COMMANDS = [
	"model",
	"thinking",
	"mode",
	"prompt",
	"skills",
	"hooks",
	"agents",
	"resume",
	"branch",
	"btw",
	"undo",
	"compact",
	"think-clean",
	"project",
	"setting",
	"retry",
	"agent-prompt",
	"new",
	"help",
	"quit",
] as const;

export function buildSlashAutocompleteItems(t: TranslateFn): Array<{ name: string; description: string }> {
	return SLASH_COMMANDS.map((name) => ({ name, description: t(`cmd_${name}`) }));
}

export interface CommandHandlers {
	onQuit: () => void;
	onRestartProject: (sessionFile?: string) => Promise<void>;
	onRetry: (useFallback: boolean) => Promise<void>;
	onCompact: (extra: string) => Promise<void>;
	onThinkClean?: (args: string) => Promise<void>;
	onAfterBranch: (editorText?: string) => void;
	onSendPrompt: (text: string) => Promise<void>;
	onAgentPrompt: (text: string) => void;
}

export async function dispatchSlashCommand(
	input: string,
	ctx: MenuContext,
	handlers: CommandHandlers,
): Promise<void> {
	const [rawCmd = "", ...rest] = input.slice(1).trim().split(/\s+/);
	const cmd = rawCmd.toLowerCase();
	const argText = rest.join(" ").trim();

	if (cmd === "quit" || cmd === "exit") return handlers.onQuit();
	if (cmd === "help") {
		const help = [
			...SLASH_COMMANDS.filter((n) => n !== "help").map((n) => `- \`/${n}\`  ${ctx.t(`cmd_${n}`)}`),
			ctx.t("helpSkillLine"),
			"",
			ctx.t("helpKeys"),
		].join("\n");
		return await ctx.overlays.showPreview(ctx.t("help"), help);
	}
	if (cmd === "model") return await runModelMenu(ctx);
	if (cmd === "thinking") return await runThinkingMenu(ctx);
	if (cmd === "mode") return await runModeMenu(ctx);
	if (cmd === "prompt") return await runPromptMenu(ctx);
	if (cmd === "skills" || cmd === "skill") {
		return await runSkillMenu(ctx, handlers.onSendPrompt);
	}
	if (cmd.startsWith("skill:")) {
		const skillName = rawCmd.slice("skill:".length).trim();
		const target = listSkills(ctx.getProject()?.root).find((s) => s.name.toLowerCase() === skillName.toLowerCase());
		if (!target) {
			ctx.appendNotice(ctx.t("skillNotFound", { name: skillName }), "warn");
			return;
		}
		await handlers.onSendPrompt(buildSkillInvocationPrompt(target, argText, (k, v) => ctx.t(k, v)));
		return;
	}
	if (cmd === "agents" || cmd === "agent") return await runAgentsMenu(ctx);
	if (cmd === "hooks" || cmd === "hook") return await runHooksMenu(ctx);
	if (cmd === "resume") {
		return await runResumeMenu(ctx, (file) => handlers.onRestartProject(file));
	}
	if (cmd === "branch") {
		return await runBranchMenu(ctx, handlers.onAfterBranch, (file) => handlers.onRestartProject(file));
	}
	if (cmd === "btw") {
		return await runBtwAction(ctx, argText);
	}
	if (cmd === "undo") {
		return await runUndoMenu(ctx);
	}
	if (cmd === "compact") {
		return await handlers.onCompact(argText);
	}
	if (cmd === "think-clean") {
		await handlers.onThinkClean?.(argText);
		return;
	}
	if (cmd === "project") {
		const changed = await pickOrCreateProject(ctx, { mandatory: false });
		if (changed) await handlers.onRestartProject(undefined);
		return;
	}
	if (cmd === "setting" || cmd === "settings") return await runSettingMenu(ctx);
	if (cmd === "retry") {
		const low = argText.toLowerCase();
		const useFallback = low === "fallback" || low === "-f";
		return await handlers.onRetry(useFallback);
	}
	if (cmd === "agent-prompt") {
		handlers.onAgentPrompt(buildExternalAgentPrompt());
		return;
	}
	if (cmd === "new") return await handlers.onRestartProject(undefined);

	ctx.appendNotice(ctx.t("unknownCmdLine", { cmd }), "warn");
}
