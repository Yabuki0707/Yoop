import path from "node:path";
import type { PiComponent, PiTuiModule } from "../agent/pi-bridge.js";
import { formatContextUsage, type ContextUsageLike } from "../core/compaction.js";
import { getPermissionMeta } from "../core/permissions.js";
import { listMainPrompts } from "../core/prompts.js";
import type { LoadedProject, ModelRef, PermissionTier, PromptState } from "../core/types.js";
import { c, footerBg } from "./theme.js";

export interface StatusBarState {
	project: LoadedProject | null;
	sessionId?: string | undefined;
	permissionTier: PermissionTier;
	promptState: PromptState;
	model: ModelRef | undefined;
	thinkingLevel: string;
	contextUsage?: ContextUsageLike | undefined;
	statusText: string;
	isBusy: boolean;
	t: (key: string) => string;
	permLabel: (tier: PermissionTier) => string;
}

export function createStatusBarComponent(
	tuiLib: PiTuiModule,
	getState: () => StatusBarState,
): PiComponent {
	const { visibleWidth, truncateToWidth } = tuiLib;
	return {
		invalidate() {},
		render(width: number): string[] {
			const s = getState();
			const w = Math.max(20, width);
			const projName = s.project ? s.project.config.name || path.basename(s.project.root) : s.t("unbound");
			const permMeta = getPermissionMeta(s.permissionTier);
			const permColor = permMeta.id === "readonly" ? c.accent : permMeta.id === "ask" ? c.warn : c.ok;
			const mainLabel =
				listMainPrompts().find((m) => m.id === s.promptState.mainPromptId)?.label ?? s.promptState.mainPromptId;

			const modelLabel = s.model ? s.model.id : s.t("noModel");
			const rightParts: string[] = [];
			if (s.statusText) rightParts.push(c.warn(s.statusText));
			else if (s.isBusy) rightParts.push(c.brandBold(s.t("busy")));

			const usage = formatContextUsage(s.contextUsage);
			if (usage) {
				const usageColor = usage.level === "danger" ? c.err : usage.level === "warn" ? c.warn : c.muted;
				rightParts.push(usageColor(usage.text));
			}
			rightParts.push(c.accent(`${modelLabel}${s.thinkingLevel ? `·${s.thinkingLevel}` : ""}`));
			const rightStr = s.project ? rightParts.join(c.subtle("  ")) : c.subtle(s.t("escQuit"));

			const leftParts = s.project
				? [
						`${c.brand("◈")} ${c.bold(projName)}`,
						...(s.sessionId ? [c.subtle(s.sessionId)] : []),
						permColor(`[${s.permLabel(permMeta.id)}]`),
						c.muted(`${mainLabel}${s.promptState.moduleIds.length > 0 ? ` · +${s.promptState.moduleIds.length}` : ""}`),
					]
				: [`${c.brand("◈")} ${c.muted(s.t("unbound"))}`];
			let leftStr = leftParts.join(c.subtle("  "));

			const rightW = visibleWidth(rightStr);
			const maxLeftW = Math.max(8, w - rightW - 4);
			if (visibleWidth(leftStr) > maxLeftW) {
				leftStr = truncateToWidth(leftStr, maxLeftW, "…");
			}
			const gap = Math.max(2, w - 2 - visibleWidth(leftStr) - rightW);
			return [footerBg(` ${leftStr}${" ".repeat(gap)}${rightStr} `)];
		},
	};
}
