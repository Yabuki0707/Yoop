import type { PiAgentSession } from "./pi-bridge.js";

export interface RetryResult {
	ok: boolean;
	mode?: "continue" | "reprompt" | undefined;
	reason?: string | undefined;
}

function isFailedAssistant(msg: { role?: string | undefined; stopReason?: string | undefined } | undefined): boolean {
	if (!msg || msg.role !== "assistant") return false;
	return msg.stopReason === "error" || msg.stopReason === "aborted";
}

export async function retryLastTurn(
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
