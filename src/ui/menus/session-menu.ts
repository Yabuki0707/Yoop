import { exportBranchToNewSessionFile, readYoopSessionIdFromFile } from "../../agent/session-fork.js";
import { formatSessionTimestamp, listProjectSessions } from "../../agent/session-history.js";
import { buildCompactInstructions } from "../../core/compaction.js";
import { listActiveSessions } from "../../core/mailbox.js";
import { buildSessionIdByFileMap } from "../../core/session-id.js";
import type { TranslateFn } from "../../core/i18n.js";
import { spawnYoopTerminal } from "../spawn-terminal.js";
import type { MenuContext } from "./types.js";

function compactSnippet(text: string, t: TranslateFn, maxLen = 58): string {
	const clean = text.replace(/\s+/g, " ").trim();
	if (!clean) return t("empty");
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
	const idByFile = buildSessionIdByFileMap();
	const activeById = new Map(listActiveSessions().map((a) => [a.sessionId, a]));
	const currentFile = agentHandle.session.sessionFile;
	const items = [
		{ value: "__new__", label: ctx.t("newSessionOption"), description: ctx.t("newSessionOptionDesc") },
		...sessions.map((info) => {
			const isCur = Boolean(currentFile && info.path === currentFile);
			const yoopId = readYoopSessionIdFromFile(info.path, idByFile);
			const active = yoopId ? activeById.get(yoopId) : undefined;
			const liveTag = active ? (active.busy ? ctx.t("sessionLiveBusy") : ctx.t("sessionLiveIdle")) : "";
			const idTag = yoopId ? ` · ${yoopId}` : "";
			const prefix = isCur ? "● " : active ? "○ " : "  ";
			const label = ctx.t("sessionItemLabel", {
				prefix,
				time: formatSessionTimestamp(info.modified),
				count: info.messageCount,
				idTag,
				liveTag,
			});
			const desc = compactSnippet(info.name || info.firstMessage, (k, v) => ctx.t(k, v));
			return { value: info.path, label, description: desc };
		}),
	];

	const picked = await ctx.overlays.selectMenu(ctx.t("cmd_resume"), items, {
		subtitle: ctx.t("resumeSubtitle", { name: project.config.name, count: sessions.length }),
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
		ctx.appendNotice(ctx.t("branchNoHistory"), "warn");
		return;
	}

	const items = [...messages].reverse().map((m, revIdx) => {
		const turnNum = messages.length - revIdx;
		return {
			value: m.entryId,
			label: `#${turnNum}  ${compactSnippet(m.text, (k, v) => ctx.t(k, v), 56)}`,
		};
	});

	const targetId = await ctx.overlays.selectMenu(ctx.t("cmd_branch"), items, {
		subtitle: ctx.t("branchPickNodeSubtitle"),
		searchable: true,
		maxVisible: 12,
	});
	if (!targetId) return;

	const mode = await ctx.overlays.selectMenu(
		ctx.t("branchModeTitle"),
		[
			{ value: "new_session_window", label: ctx.t("branchModeWindowLabel"), description: ctx.t("branchModeWindowDesc") },
			{ value: "new_session_here", label: ctx.t("branchModeHereLabel"), description: ctx.t("branchModeHereDesc") },
			{ value: "plain", label: ctx.t("branchModePlainLabel"), description: ctx.t("branchModePlainDesc") },
			{ value: "summary", label: ctx.t("branchModeSummaryLabel"), description: ctx.t("branchModeSummaryDesc") },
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
				ctx.appendNotice(
					ctx.t("branchSwitchedNotice", { forked: forked.yoopSessionId, original: agentHandle.sessionId }),
					"ok",
				);
				return;
			}
			const launch = await spawnYoopTerminal({
				projectRoot: project.root,
				sessionFile: forked.sessionFile,
				t: (k, v) => ctx.t(k, v),
			});
			if (launch.ok) {
				ctx.appendNotice(ctx.t("branchOpenedNotice", { forked: forked.yoopSessionId }), "ok");
			} else {
				ctx.appendNotice(
					ctx.t("branchWindowFailed", { forked: forked.yoopSessionId, command: launch.fallbackCommand }),
					"warn",
				);
			}
		} catch (err) {
			ctx.appendNotice(
				ctx.t("branchCreateFailed", { error: err instanceof Error ? err.message : String(err) }),
				"err",
			);
		}
		return;
	}

	ctx.appendNotice(mode === "summary" ? ctx.t("branchSummarizing") : ctx.t("branchSwitching"), "info");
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
			ctx.appendNotice(ctx.t("branchSwitchCancelled"), "warn");
			return;
		}
		onAfterBranch(res.editorText);
		ctx.appendNotice(mode === "summary" ? ctx.t("branchSwitchedSummary") : ctx.t("branchSwitchedPlain"), "ok");
	} catch (err) {
		ctx.appendNotice(
			ctx.t("branchSwitchFailed", { error: err instanceof Error ? err.message : String(err) }),
			"err",
		);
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
		const launch = await spawnYoopTerminal({
			projectRoot: project.root,
			sessionFile: forked.sessionFile,
			initialPrompt: initialPrompt || undefined,
			t: (k, v) => ctx.t(k, v),
		});
		if (launch.ok) {
			const tail = initialPrompt ? ctx.t("btwPromptIncluded") : ctx.t("btwReady");
			ctx.appendNotice(ctx.t("btwOpenedNotice", { forked: forked.yoopSessionId, tail }), "ok");
		} else {
			ctx.appendNotice(
				ctx.t("btwWindowFailed", { forked: forked.yoopSessionId, command: launch.fallbackCommand }),
				"warn",
			);
		}
	} catch (err) {
		ctx.appendNotice(
			ctx.t("btwCreateFailed", { error: err instanceof Error ? err.message : String(err) }),
			"err",
		);
	}
}
