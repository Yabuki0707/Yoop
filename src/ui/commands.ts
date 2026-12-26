import { runAgentsMenu } from "./menus/agents-menu.js";
import { runModeMenu, runModelMenu, runThinkingMenu } from "./menus/model-menu.js";
import { pickOrCreateProject } from "./menus/project-menu.js";
import { runPromptMenu } from "./menus/prompt-menu.js";
import { runSettingMenu } from "./menus/setting-menu.js";
import type { MenuContext } from "./menus/types.js";

export const SLASH_COMMANDS = [
	"model",
	"thinking",
	"mode",
	"prompt",
	"agents",
	"project",
	"setting",
	"retry",
	"new",
	"help",
	"quit",
] as const;

export function buildSlashAutocompleteItems(t: (key: string) => string): Array<{ name: string; description: string }> {
	return SLASH_COMMANDS.map((name) => ({ name, description: t(`cmd_${name}`) }));
}

export interface CommandHandlers {
	onQuit: () => void;
	onRestartProject: () => Promise<void>;
	onRetry: () => Promise<void>;
}

export async function dispatchSlashCommand(
	input: string,
	ctx: MenuContext,
	handlers: CommandHandlers,
): Promise<void> {
	const cmd = (input.slice(1).split(/\s+/)[0] ?? "").toLowerCase();

	if (cmd === "quit" || cmd === "exit") return handlers.onQuit();
	if (cmd === "help") {
		const help = [
			...SLASH_COMMANDS.filter((n) => n !== "help").map((n) => `- \`/${n}\`　${ctx.t(`cmd_${n}`)}`),
			"",
			ctx.t("helpKeys"),
		].join("\n");
		return await ctx.overlays.showPreview(ctx.t("help"), help);
	}
	if (cmd === "model") return await runModelMenu(ctx);
	if (cmd === "thinking") return await runThinkingMenu(ctx);
	if (cmd === "mode") return await runModeMenu(ctx);
	if (cmd === "prompt") return await runPromptMenu(ctx);
	if (cmd === "agents" || cmd === "agent") return await runAgentsMenu(ctx);
	if (cmd === "project") {
		const changed = await pickOrCreateProject(ctx, { mandatory: false });
		if (changed) await handlers.onRestartProject();
		return;
	}
	if (cmd === "setting" || cmd === "settings") return await runSettingMenu(ctx);
	if (cmd === "retry") return await handlers.onRetry();
	if (cmd === "new") return await handlers.onRestartProject();

	ctx.appendNotice(`${ctx.t("unknownCmd")}：/${cmd}`, "warn");
}
