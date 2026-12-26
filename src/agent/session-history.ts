import { loadPi, type PiAgentMessage, type PiSessionInfo } from "./pi-bridge.js";

export interface TranscriptEntry {
	role: "user" | "assistant";
	text: string;
	thinking?: string | undefined;
}

function extractTextFromContent(content: PiAgentMessage["content"]): string {
	if (typeof content === "string") return content;
	if (!Array.isArray(content)) return "";
	const parts: string[] = [];
	for (const part of content) {
		if (part && part.type === "text" && typeof part.text === "string" && part.text.length > 0) {
			parts.push(part.text);
		}
	}
	return parts.join("");
}

function extractThinkingFromContent(content: PiAgentMessage["content"]): string {
	if (!Array.isArray(content)) return "";
	const parts: string[] = [];
	for (const part of content) {
		if (
			part &&
			part.type === "thinking" &&
			part.redacted !== true &&
			typeof part.thinking === "string" &&
			part.thinking.trim().length > 0
		) {
			parts.push(part.thinking.trim());
		}
	}
	return parts.join("\n\n");
}

export function extractTranscriptMessages(
	messages: readonly PiAgentMessage[] | null | undefined,
): TranscriptEntry[] {
	if (!Array.isArray(messages) || messages.length === 0) return [];
	const out: TranscriptEntry[] = [];
	for (const msg of messages) {
		if (!msg) continue;
		if (msg.role === "user") {
			const text = extractTextFromContent(msg.content);
			if (text.trim().length > 0) out.push({ role: "user", text });
		} else if (msg.role === "assistant") {
			if (msg.stopReason === "error") continue;
			const text = extractTextFromContent(msg.content);
			const thinking = extractThinkingFromContent(msg.content);
			if (text.trim().length > 0 || thinking.length > 0) {
				out.push({
					role: "assistant",
					text,
					...(thinking ? { thinking } : {}),
				});
			}
		}
	}
	return out;
}

export async function listProjectSessions(
	projectRoot: string,
	sessionDir: string,
): Promise<PiSessionInfo[]> {
	const pi = await loadPi();
	const list = await pi.SessionManager.list(projectRoot, sessionDir);
	return [...list].sort((a, b) => b.modified.getTime() - a.modified.getTime());
}

export function formatSessionTimestamp(date: Date): string {
	const mm = String(date.getMonth() + 1).padStart(2, "0");
	const dd = String(date.getDate()).padStart(2, "0");
	const hh = String(date.getHours()).padStart(2, "0");
	const mi = String(date.getMinutes()).padStart(2, "0");
	return `${mm}-${dd} ${hh}:${mi}`;
}
