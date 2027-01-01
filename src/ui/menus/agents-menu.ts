import type { MenuContext } from "./types.js";

export async function runAgentsMenu(ctx: MenuContext): Promise<void> {
	const records = ctx.subagentManager.getSnapshot();
	if (records.length === 0) {
		ctx.appendNotice(ctx.t("noAgents"), "info");
		return;
	}
	const items = [
		...records.map((r) => {
			const secs = (((r.endedAt ?? Date.now()) - r.startedAt) / 1000).toFixed(1);
			const st =
				r.status === "running"
					? ctx.t("running")
					: r.status === "done"
						? ctx.t("done")
						: r.status === "aborted"
							? ctx.t("aborted")
							: ctx.t("failed");
			return {
				value: r.id,
				label: ctx.t("agentMenuLabel", { status: st, role: r.role, secs, chars: r.chars }),
				description: r.task.slice(0, 56),
			};
		}),
		{ value: "__clear__", label: ctx.t("clearDone") },
		...(ctx.subagentManager.hasRunning() ? [{ value: "__abort__", label: ctx.t("abortAll") }] : []),
	];
	const picked = await ctx.overlays.selectMenu(ctx.t("agents"), items);
	if (!picked) return;
	if (picked === "__clear__") {
		ctx.subagentManager.clearFinished();
		return;
	}
	if (picked === "__abort__") {
		ctx.subagentManager.abortAll();
		return;
	}
	const target = records.find((r) => r.id === picked);
	if (target) {
		const modeText = target.readOnly ? ctx.t("readOnly") : ctx.t("writable");
		const header = `**${target.role}** · ${modeText} · \`${target.modelId}\`\n\n${target.task}\n\n---\n\n`;
		const body =
			target.status === "error"
				? ctx.t("agentFailedDetail", { error: target.error })
				: target.output || ctx.t("empty");
		await ctx.overlays.showPreview(target.role, header + body);
	}
}
