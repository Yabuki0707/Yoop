import path from "node:path";
import type { MenuContext } from "./types.js";

function formatTime(ts: number): string {
	const d = new Date(ts);
	const hh = String(d.getHours()).padStart(2, "0");
	const mi = String(d.getMinutes()).padStart(2, "0");
	const ss = String(d.getSeconds()).padStart(2, "0");
	return `${hh}:${mi}:${ss}`;
}

export async function runUndoMenu(ctx: MenuContext): Promise<void> {
	const agentHandle = ctx.getAgentHandle();
	if (!agentHandle) {
		ctx.appendNotice(ctx.t("modelNotReady"), "err");
		return;
	}

	const checkpoints = agentHandle.checkpointStore.list();
	if (checkpoints.length === 0) {
		ctx.appendNotice(ctx.t("undoNoSnapshots"), "info");
		return;
	}

	const latest = checkpoints[0]!;
	const items = [
		{
			value: "__latest__",
			label: ctx.t("undoLatestLabel", { path: latest.relPath }),
			description: ctx.t("undoLatestDesc", {
				time: formatTime(latest.timestamp),
				action: latest.existed ? ctx.t("undoRestoreOld") : ctx.t("undoDeleteNew"),
			}),
		},
		...checkpoints.map((cp, idx) => ({
			value: cp.id,
			label: `#${idx + 1}  ${formatTime(cp.timestamp)} · ${cp.relPath}`,
			description: ctx.t("undoItemDesc", { tool: cp.toolName, count: idx + 1 }),
		})),
	];

	const picked = await ctx.overlays.selectMenu(ctx.t("cmd_undo"), items, {
		subtitle: ctx.t("undoSubtitle", { count: checkpoints.length }),
		maxVisible: 12,
		width: "78%",
	});
	if (!picked) return;

	let res =
		picked === "__latest__"
			? agentHandle.checkpointStore.undoLatest()
			: agentHandle.checkpointStore.undoTo(picked);

	if (!res.ok && res.code === "STALE") {
		const detail = ctx.t("undoStaleDetail", { reason: res.reason ?? ctx.t("fileModifiedManually") });
		const approved = await ctx.overlays.confirmDialog(ctx.t("undoStaleTitle"), detail);
		if (!approved) {
			ctx.appendNotice(ctx.t("undoCancelled"), "warn");
			return;
		}
		res =
			picked === "__latest__"
				? agentHandle.checkpointStore.undoLatest({ force: true })
				: agentHandle.checkpointStore.undoTo(picked, { force: true });
	}

	if (!res.ok) {
		ctx.appendNotice(res.reason ?? ctx.t("undoFailed"), "err");
		return;
	}

	for (const filePath of res.restoredFiles) {
		agentHandle.fingerprintStore.recordFromDisk(filePath);
	}
	const names = res.restoredFiles.map((f) => path.basename(f)).join(ctx.t("listSep"));
	ctx.appendNotice(ctx.t("undoDoneNotice", { count: res.restoredCount, files: names }), "ok");
}
