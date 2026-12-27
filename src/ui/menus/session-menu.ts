import { exportBranchToNewSessionFile, readYoopSessionIdFromFile } from "../../agent/session-fork.js";
import { formatSessionTimestamp, listProjectSessions } from "../../agent/session-history.js";
import { buildCompactInstructions } from "../../core/compaction.js";
import { listActiveSessions } from "../../core/mailbox.js";
import { spawnYoopTerminal } from "../spawn-terminal.js";
import type { MenuContext } from "./types.js";

function compactSnippet(text: string, maxLen = 58): string {
	const clean = text.replace(/\s+/g, " ").trim();
	if (!clean) return "（空）";
	return clean.length > maxLen ? `${clean.slice(0, maxLen)}…` : clean;
}

export async function runResumeMenu(
	ctx: MenuContext,
	onOpenSession: (sessionFile: string | undefined) => Promise<void>,
): Promise<void> {
	const project = ctx.getProject();
	const agentHandle = ctx.getAgentHandle();
	if (!project || !agentHandle) {
		ctx.appendNotice(ctx.t("modelNotReady"), "err");
		return;
	}

	const sessions = await listProjectSessions(project.root, agentHandle.sessionDir);
	const activeById = new Map(listActiveSessions().map((a) => [a.sessionId, a]));
	const currentFile = agentHandle.session.sessionFile;
	const items = [
		{ value: "__new__", label: "＋ 开启全新会话", description: "保留项目设定，清空对话上下文" },
		...sessions.map((info) => {
			const isCur = Boolean(currentFile && info.path === currentFile);
			const yoopId = readYoopSessionIdFromFile(info.path);
			const active = yoopId ? activeById.get(yoopId) : undefined;
			const liveTag = active ? (active.busy ? " · 在线忙碌" : " · 在线空闲") : "";
			const idTag = yoopId ? ` · ${yoopId}` : "";
			const prefix = isCur ? "● " : active ? "○ " : "  ";
			const label = `${prefix}${formatSessionTimestamp(info.modified)} · ${info.messageCount}条${idTag}${liveTag}`;
			const desc = compactSnippet(info.name || info.firstMessage);
			return { value: info.path, label, description: desc };
		}),
	];

	const picked = await ctx.overlays.selectMenu(ctx.t("cmd_resume"), items, {
		subtitle: `${project.config.name}（${sessions.length} 条历史）`,
		searchable: true,
		maxVisible: 12,
	});
	if (!picked) return;
	if (picked === "__new__") {
		await onOpenSession(undefined);
		return;
	}
	await onOpenSession(picked);
}

export async function runBranchMenu(
	ctx: MenuContext,
	onAfterBranch: (editorText?: string) => void,
	onSwitchSession: (sessionFile: string) => Promise<void>,
): Promise<void> {
	const project = ctx.getProject();
	const agentHandle = ctx.getAgentHandle();
	const session = agentHandle?.session;
	if (!project || !agentHandle || !session || typeof session.getUserMessagesForForking !== "function" || typeof session.navigateTree !== "function") {
		ctx.appendNotice(ctx.t("modelNotReady"), "err");
		return;
	}

	const messages = session.getUserMessagesForForking();
	if (messages.length === 0) {
		ctx.appendNotice("当前会话暂无可分支的历史节点", "warn");
		return;
	}

	const items = [...messages].reverse().map((m, revIdx) => {
		const turnNum = messages.length - revIdx;
		return {
			value: m.entryId,
			label: `#${turnNum}  ${compactSnippet(m.text, 56)}`,
		};
	});

	const targetId = await ctx.overlays.selectMenu(ctx.t("cmd_branch"), items, {
		subtitle: "选择要分支或回退的提问节点",
		searchable: true,
		maxVisible: 12,
	});
	if (!targetId) return;

	const mode = await ctx.overlays.selectMenu(
		"分支方式",
		[
			{ value: "new_session_window", label: "另开新会话（新终端并行）", description: "原会话不动，从该节点导出独立新会话并新开窗口" },
			{ value: "new_session_here", label: "另开新会话（切过去）", description: "原会话完整保留在 /resume，本窗口切到新会话" },
			{ value: "plain", label: "原地分叉重写", description: "在同一会话内回退到该节点重写" },
			{ value: "summary", label: "保留旧线摘要后分叉", description: "用小说交接单总结被放弃分支的关键信息" },
		],
		{ width: "74%" },
	);
	if (!mode) return;

	if (mode === "new_session_here" || mode === "new_session_window") {
		try {
			const forked = exportBranchToNewSessionFile({
				session,
				targetLeafId: targetId,
				projectRoot: project.root,
				sessionDir: agentHandle.sessionDir,
			});
			if (mode === "new_session_here") {
				await onSwitchSession(forked.sessionFile);
				ctx.appendNotice(`已切换到新分支会话 ${forked.yoopSessionId}（原会话 ${agentHandle.sessionId} 已保留在 /resume）`, "ok");
				return;
			}
			const launch = spawnYoopTerminal({
				projectRoot: project.root,
				sessionFile: forked.sessionFile,
			});
			if (launch.ok) {
				ctx.appendNotice(`已在新终端打开分支会话 ${forked.yoopSessionId}（可用 send_message 互相沟通）`, "ok");
			} else {
				ctx.appendNotice(`分支会话 ${forked.yoopSessionId} 已创建，但未能自动弹窗：${launch.fallbackCommand}`, "warn");
			}
		} catch (err) {
			ctx.appendNotice(`创建分支会话失败：${err instanceof Error ? err.message : String(err)}`, "err");
		}
		return;
	}

	ctx.appendNotice(mode === "summary" ? "正在整理旧分支摘要并切换分支…" : "正在切换分支…", "info");
	try {
		const res = await session.navigateTree(
			targetId,
			mode === "summary"
				? {
						summarize: true,
						customInstructions: buildCompactInstructions(),
						replaceInstructions: true,
					}
				: { summarize: false },
		);
		if (res.cancelled || res.aborted) {
			ctx.appendNotice("已取消分支切换", "warn");
			return;
		}
		onAfterBranch(res.editorText);
		ctx.appendNotice(mode === "summary" ? "已切到新分支（保留旧线摘要）" : "已切到新分支，可直接修改重写", "ok");
	} catch (err) {
		ctx.appendNotice(`分支切换失败：${err instanceof Error ? err.message : String(err)}`, "err");
	}
}

export async function runBtwAction(ctx: MenuContext, initialPrompt: string): Promise<void> {
	const project = ctx.getProject();
	const agentHandle = ctx.getAgentHandle();
	if (!project || !agentHandle) {
		ctx.appendNotice(ctx.t("modelNotReady"), "err");
		return;
	}
	try {
		const forked = exportBranchToNewSessionFile({
			session: agentHandle.session,
			projectRoot: project.root,
			sessionDir: agentHandle.sessionDir,
		});
		const launch = spawnYoopTerminal({
			projectRoot: project.root,
			sessionFile: forked.sessionFile,
			initialPrompt: initialPrompt || undefined,
		});
		if (launch.ok) {
			const tail = initialPrompt ? "并已传入首句问题" : "可直接提问或并行处理";
			ctx.appendNotice(`已在新终端打开旁路会话 ${forked.yoopSessionId}（${tail}）`, "ok");
		} else {
			ctx.appendNotice(`旁路会话 ${forked.yoopSessionId} 已创建，但未能自动弹窗：${launch.fallbackCommand}`, "warn");
		}
	} catch (err) {
		ctx.appendNotice(`创建旁路会话失败：${err instanceof Error ? err.message : String(err)}`, "err");
	}
}
