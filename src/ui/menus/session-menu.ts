import { formatSessionTimestamp, listProjectSessions } from "../../agent/session-history.js";
import { buildCompactInstructions } from "../../core/compaction.js";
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
	const currentFile = agentHandle.session.sessionFile;
	const items = [
		{ value: "__new__", label: "＋ 开启全新会话", description: "保留项目设定，清空对话上下文" },
		...sessions.map((info) => {
			const isCur = Boolean(currentFile && info.path === currentFile);
			const prefix = isCur ? "● " : "  ";
			const label = `${prefix}${formatSessionTimestamp(info.modified)} · ${info.messageCount}条`;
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
): Promise<void> {
	const agentHandle = ctx.getAgentHandle();
	const session = agentHandle?.session;
	if (!session || typeof session.getUserMessagesForForking !== "function" || typeof session.navigateTree !== "function") {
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
		subtitle: "选择要回退分叉的提问节点",
		searchable: true,
		maxVisible: 12,
	});
	if (!targetId) return;

	const mode = await ctx.overlays.selectMenu(
		"分支方式",
		[
			{ value: "plain", label: "直接分叉重写", description: "不带旧线摘要，从该节点彻底另起分支" },
			{ value: "summary", label: "保留旧线摘要后分叉", description: "用小说交接单总结被放弃分支的关键信息" },
		],
		{ width: "62%" },
	);
	if (!mode) return;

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
