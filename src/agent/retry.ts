import type { ModelRef } from "../core/types.js";
import type { PiAgentMessage, PiAgentSession } from "./pi-bridge.js";

export interface RetryOptions {
	fallbackModel?: ModelRef | undefined;
}

export interface RetryResult {
	ok: boolean;
	mode?: "continue" | "reprompt" | undefined;
	usedFallback?: boolean | undefined;
	reason?: string | undefined;
}

function isFailedAssistant(msg: PiAgentMessage | undefined): boolean {
	if (!msg || msg.role !== "assistant") return false;
	return msg.stopReason === "error" || msg.stopReason === "aborted";
}

function contentToText(content: PiAgentMessage["content"]): string {
	if (typeof content === "string") return content;
	if (!Array.isArray(content)) return "";
	return content
		.map((part) => (part?.type === "text" && typeof part.text === "string" ? part.text : ""))
		.join("");
}

function lastUserPromptFromSession(session: PiAgentSession): string | null {
	const msgs = session.messages ?? session.agent?.state?.messages ?? [];
	for (let i = msgs.length - 1; i >= 0; i--) {
		const msg = msgs[i];
		if (msg?.role !== "user") continue;
		const text = contentToText(msg.content).trim();
		if (text) return text;
	}
	return null;
}

function findFailedTailEntryId(session: PiAgentSession): string | null {
	const branch = session.sessionManager?.getBranch() ?? [];
	for (let i = branch.length - 1; i >= 0; i--) {
		const entry = branch[i]!;
		if (entry.type === "message" && isFailedAssistant(entry.message)) return entry.id;
	}
	return null;
}

async function runCoreRetry(session: PiAgentSession): Promise<RetryResult> {
	const agent = session.agent;
	const sm = session.sessionManager;
	const msgs = agent?.state?.messages;
	const tail = Array.isArray(msgs) ? msgs[msgs.length - 1] : undefined;
	if (agent?.state && sm && typeof agent.continue === "function" && isFailedAssistant(tail)) {
		const failedEntryId = findFailedTailEntryId(session);
		if (!failedEntryId) return { ok: false, reason: "无法定位失败的会话条目" };
		sm.appendContextEdit(failedEntryId, null);
		agent.state.messages = sm.buildSessionProjection().messages;
		await agent.continue();
		return { ok: true, mode: "continue" };
	}

	const lastUserPrompt = lastUserPromptFromSession(session);
	if (lastUserPrompt) {
		await session.prompt(lastUserPrompt);
		return { ok: true, mode: "reprompt" };
	}

	return { ok: false, reason: "无可重试的请求" };
}

export async function retryLastTurn(session: PiAgentSession, options?: RetryOptions): Promise<RetryResult> {
	const fallback = options?.fallbackModel;
	const prevModel = session.model;
	const shouldSwitch = Boolean(fallback && fallback !== prevModel);

	if (shouldSwitch && fallback) {
		await session.setModel(fallback);
	}

	try {
		const res = await runCoreRetry(session);
		return shouldSwitch ? { ...res, usedFallback: true } : res;
	} finally {
		if (shouldSwitch && prevModel) {
			await session.setModel(prevModel);
		}
	}
}
