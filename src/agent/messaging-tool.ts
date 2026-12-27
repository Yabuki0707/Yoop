import { loadTypeBox, type PiCustomTool } from "./pi-bridge.js";
import { deliverMailboxMessage } from "../core/mailbox.js";

export interface SendMessageToolParams {
	to: string;
	message: string;
}

export interface CreateSendMessageToolOptions {
	getSelfSessionId: () => string;
}

export function formatReceiptText(receipt: ReturnType<typeof deliverMailboxMessage>): string {
	const stateLine = receipt.ok ? "发送成功" : "发送失败";
	const lines = [
		`[${stateLine}] 目标会话：${receipt.toSessionId || "（未提供）"}`,
		`状态说明：${receipt.note}`,
	];
	if (receipt.messageId) {
		lines.push(`消息编号：${receipt.messageId}`);
	}
	if (receipt.ok) {
		lines.push(`你的会话号：${receipt.fromSessionId}（对方如需回信会发送到你的会话号，本工具为异步发送不等待回复）`);
	}
	return lines.join("\n");
}

export async function createSendMessageToolDefinition(
	opts: CreateSendMessageToolOptions,
): Promise<PiCustomTool<SendMessageToolParams>> {
	const { Type } = await loadTypeBox();

	return {
		name: "send_message",
		label: "发送消息",
		description:
			"向另一个 Yoop 会话（按唯一会话号，如 s-abc123）发送跨会话协作消息。" +
			"工具会返回明确的发送回执，说明是否发出成功以及目标会话当前是否在线（在线空闲会自动唤醒、在线忙碌会排队、离线会存入邮箱等待对方下次恢复会话时收取）。",
		parameters: Type.Object({
			to: Type.String({ description: "目标会话号（唯一 ID，形如 s-xxxxxx）" }),
			message: Type.String({ description: "要发送给对方 Agent 的消息内容" }),
		}),
		async execute(_toolCallId, params) {
			const receipt = deliverMailboxMessage({
				fromSessionId: opts.getSelfSessionId(),
				toSessionId: params.to,
				text: params.message,
			});
			return {
				content: [{ type: "text", text: formatReceiptText(receipt) }],
				details: receipt,
				isError: !receipt.ok,
			};
		},
	};
}
