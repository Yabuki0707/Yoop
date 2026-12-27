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
		ctx.appendNotice("暂无可撤回的文件修改快照", "info");
		return;
	}

	const latest = checkpoints[0]!;
	const items = [
		{
			value: "__latest__",
			label: `↩ 撤回最近一次修改 · ${latest.relPath}`,
			description: `${formatTime(latest.timestamp)} · ${latest.existed ? "恢复旧内容" : "删除新建文件"}`,
		},
		...checkpoints.map((cp, idx) => ({
			value: cp.id,
			label: `#${idx + 1}  ${formatTime(cp.timestamp)} · ${cp.relPath}`,
			description: `${cp.toolName} · 回滚至此及之后共 ${idx + 1} 次修改`,
		})),
	];

	const picked = await ctx.overlays.selectMenu(ctx.t("cmd_undo"), items, {
		subtitle: `共 ${checkpoints.length} 个文件快照（自动在 write / edit 前保存）`,
		maxVisible: 12,
		width: "78%",
	});
	if (!picked) return;

	const res =
		picked === "__latest__"
			? agentHandle.checkpointStore.undoLatest()
			: agentHandle.checkpointStore.undoTo(picked);

	if (!res.ok) {
		ctx.appendNotice(res.reason ?? "撤回失败", "err");
		return;
	}

	for (const filePath of res.restoredFiles) {
		agentHandle.fingerprintStore.recordFromDisk(filePath);
	}
	const names = res.restoredFiles.map((f) => path.basename(f)).join("、");
	ctx.appendNotice(`已撤回 ${res.restoredCount} 次修改，恢复文件：${names}`, "ok");
}
