import type { ModelRef } from "../core/types.js";
import type { PiAgentSession } from "./pi-bridge.js";

export interface RetryOptions {
	fallbackModel?: ModelRef | undefined;
}

export interface RetryResult {
	ok: boolean;
	mode?: "continue" | "reprompt" | undefined;
	usedFallback?: boolean | undefined;
	reason?: string | undefined;
}

function isFailedAssistant(msg: { role?: string | undefined; stopReason?: string | undefined } | undefined): boolean {
	if (!msg || msg.role !== "assistant") return false;
	return msg.stopReason === "error" || msg.stopReason === "aborted";
}

async function runCoreRetry(
	session: PiAgentSession,
	lastUserPrompt: string | null,
): Promise<RetryResult> {
	const agent = session.agent;
	const msgs = agent?.state?.messages;
	if (agent && Array.isArray(msgs) && msgs.length > 0 && isFailedAssistant(msgs[msgs.length - 1])) {
		const trimmed = [...msgs];
		while (trimmed.length > 0 && isFailedAssistant(trimmed[trimmed.length - 1])) {
			trimmed.pop();
		}
		if (trimmed.length > 0 && typeof agent.replaceMessages === "function" && typeof agent.continue === "function") {
			agent.replaceMessages(trimmed);
			await agent.continue();
			return { ok: true, mode: "continue" };
		}
	}

	if (lastUserPrompt && lastUserPrompt.trim().length > 0) {
		await session.prompt(lastUserPrompt);
		return { ok: true, mode: "reprompt" };
	}

	return { ok: false, reason: "无可重试的请求" };
}

export async function retryLastTurn(
	session: PiAgentSession,
	lastUserPrompt: string | null,
	options?: RetryOptions,
): Promise<RetryResult> {
	const fallback = options?.fallbackModel;
	const prevModel = session.model;
	const shouldSwitch = Boolean(fallback && fallback !== prevModel);

	if (shouldSwitch && fallback) {
		await session.setModel(fallback);
	}

	try {
		const res = await runCoreRetry(session, lastUserPrompt);
		return shouldSwitch ? { ...res, usedFallback: true } : res;
	} finally {
		if (shouldSwitch && prevModel) {
			await session.setModel(prevModel);
		}
	}
}
