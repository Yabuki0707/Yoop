import type {
	PiContainer,
	PiMarkdown,
	PiSessionEvent,
	PiTuiAltScreen,
	PiTuiModule,
} from "../agent/pi-bridge.js";
import { formatCompactionFailure } from "../core/compaction.js";
import { c, createMarkdownTheme, toolErrorBg } from "./theme.js";
import type { ThinkingBlockController } from "./thinking-block.js";
import type { ToolCardController } from "./tool-cards.js";

export function classifyProviderError(errorMessage: string): string | null {
	const msg = errorMessage || "";
	if (/content_filter|data_inspection_failed|sensitive|moderation|safety|inappropriate|risk|policy|blocked|audit|违禁|敏感|合规|审核/i.test(msg)) {
		return "可能触发厂商内容审核 / 敏感词拦截，可改写措辞或 /model 切换模型后 /retry";
	}
	if (/401|403|invalid[_ ]api[_ ]key|unauthorized|forbidden|authentication/i.test(msg)) {
		return "鉴权失败，请检查 /model -> 厂商 API Key 与套餐端点是否匹配";
	}
	if (/429|rate[_ ]limit|quota|insufficient[_ ]balance|1113|overloaded/i.test(msg)) {
		return "触发限流或余额不足，可稍后 /retry 或切换模型";
	}
	if (/econnrefused|etimedout|enotfound|fetch failed|network|socket|timeout/i.test(msg)) {
		return "网络连接失败，请检查接口地址、代理或本地服务是否启动";
	}
	return null;
}

export class SessionStreamController {
	private pendingStreamText = "";
	private streamingComponent: PiMarkdown | null = null;
	private emittedTextInTurn = false;

	constructor(
		private readonly tuiLib: PiTuiModule,
		private readonly tui: PiTuiAltScreen,
		private readonly transcript: PiContainer,
		private readonly toolCards: ToolCardController,
		private readonly t: (key: string) => string,
		private readonly setStatusText: (text: string) => void,
		private readonly onNotice?: (msg: string, level?: "info" | "ok" | "warn" | "err") => void,
		private readonly onTurnError?: (errorMessage: string) => void,
		private readonly hasFallbackModel?: () => boolean,
		private readonly thinkingBlocks?: ThinkingBlockController,
	) {}

	reset(): void {
		this.thinkingBlocks?.finishStreaming();
		this.pendingStreamText = "";
		this.streamingComponent = null;
		this.emittedTextInTurn = false;
	}

	renderErrorCard(rawError: string): void {
		const clean = (rawError || "未知错误").trim().slice(0, 400);
		const hint = classifyProviderError(clean);
		const lines = [
			`${c.err("✕")} ${c.bold("模型请求失败")}`,
			c.toolError(clean),
		];
		if (hint) lines.push(c.warn(hint));
		const retryHint = this.hasFallbackModel?.()
			? "输入 /retry 重试 · /retry fallback 用备用模型接力 · /model 切换模型"
			: "输入 /retry 重试 · /model 切换模型后重试";
		lines.push(c.subtle(retryHint));

		const box = new this.tuiLib.Box(1, 0, toolErrorBg);
		box.addChild(new this.tuiLib.Text(lines.join("\n"), 0, 0));
		this.transcript.addChild(new this.tuiLib.Spacer(1));
		this.transcript.addChild(box);
		this.tui.requestRender();
	}

	handleEvent(event: PiSessionEvent): void {
		if (event.type === "message_start" && event.message?.role === "assistant") {
			this.reset();
			return;
		}
		if (event.type === "message_update") {
			const ae = event.assistantMessageEvent;
			if (ae?.type === "text_delta") {
				this.thinkingBlocks?.finishStreaming();
				const delta = ae.delta ?? "";
				if (!this.streamingComponent) {
					if (!delta.trim()) return;
					this.transcript.addChild(new this.tuiLib.Spacer(1));
					this.streamingComponent = new this.tuiLib.Markdown("", 1, 0, createMarkdownTheme());
					this.transcript.addChild(this.streamingComponent);
				}
				this.pendingStreamText += delta;
				this.emittedTextInTurn = true;
				this.streamingComponent.setText(this.pendingStreamText);
				this.tui.requestRender();
			} else if (ae?.type === "thinking_start") {
				this.setStatusText(this.t("thinking"));
				this.thinkingBlocks?.startStreaming();
				this.tui.requestRender();
			} else if (ae?.type === "thinking_delta") {
				this.thinkingBlocks?.appendDelta(ae.delta ?? "");
			} else if (ae?.type === "thinking_end") {
				this.setStatusText("");
				this.thinkingBlocks?.finishStreaming();
				this.tui.requestRender();
			}
			return;
		}
		if (event.type === "message_end") {
			const msg = event.message;
			const hadText = this.emittedTextInTurn;
			this.reset();
			this.setStatusText("");
			if (msg?.role === "assistant") {
				if (msg.stopReason === "error") {
					const errMsg = msg.errorMessage || "厂商未返回具体错误信息";
					this.renderErrorCard(errMsg);
					this.onTurnError?.(errMsg);
					return;
				}
				if (msg.stopReason === "aborted" && !hadText) {
					this.onNotice?.("已中止生成", "warn");
				}
			}
			this.tui.requestRender();
			return;
		}
		if (event.type === "auto_retry_start") {
			const attempt = event.attempt ?? 1;
			const max = event.maxAttempts ?? 1;
			const secs = Math.max(1, Math.ceil((event.delayMs ?? 1000) / 1000));
			const errText = event.errorMessage ? `（${event.errorMessage.slice(0, 80)}）` : "";
			this.setStatusText(`重试 ${attempt}/${max} (${secs}s)…`);
			this.onNotice?.(`请求失败，${secs}s 后自动重试 ${attempt}/${max}${errText}`, "warn");
			this.tui.requestRender();
			return;
		}
		if (event.type === "auto_retry_end") {
			this.setStatusText("");
			if (event.success === false) {
				const attempts = event.attempt ?? 0;
				this.onNotice?.(`自动重试 ${attempts} 次后仍失败，可输入 /retry 重试或 /model 换模型`, "err");
			}
			this.tui.requestRender();
			return;
		}
		if (event.type === "compaction_end" && event.errorMessage) {
			if (event.reason === "manual") return;
			const formatted = formatCompactionFailure(event.errorMessage);
			this.onNotice?.(formatted.message, formatted.level);
			return;
		}
		if (event.type === "tool_execution_start") {
			this.thinkingBlocks?.finishStreaming();
			this.toolCards.startTool(event.toolCallId, event.toolName ?? "", event.args);
		} else if (event.type === "tool_execution_end") {
			this.toolCards.finishTool(event.toolCallId, Boolean(event.isError), event.result);
		}
	}
}
