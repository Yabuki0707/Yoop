import type {
	PiContainer,
	PiMarkdown,
	PiSessionEvent,
	PiTuiAltScreen,
	PiTuiModule,
} from "../agent/pi-bridge.js";
import { formatCompactionFailure } from "../core/compaction.js";
import type { TranslateFn } from "../core/i18n.js";
import { c, createMarkdownTheme, toolErrorBg } from "./theme.js";
import type { ThinkingBlockController } from "./thinking-block.js";
import type { ToolCardController } from "./tool-cards.js";

export function classifyProviderError(errorMessage: string, t: TranslateFn): string | null {
	const msg = errorMessage || "";
	if (/content_filter|data_inspection_failed|sensitive|moderation|safety|inappropriate|risk|policy|blocked|audit|\u8fdd\u7981|\u654f\u611f|\u5408\u89c4|\u5ba1\u6838/i.test(msg)) {
		return t("errorHintModeration");
	}
	if (/401|403|invalid[_ ]api[_ ]key|unauthorized|forbidden|authentication/i.test(msg)) {
		return t("errorHintAuth");
	}
	if (/429|rate[_ ]limit|quota|insufficient[_ ]balance|1113|overloaded/i.test(msg)) {
		return t("errorHintRateLimit");
	}
	if (/econnrefused|etimedout|enotfound|fetch failed|network|socket|timeout/i.test(msg)) {
		return t("errorHintNetwork");
	}
	return null;
}

export class SessionStreamController {
	private pendingStreamText = "";
	private streamingComponent: PiMarkdown | null = null;
	private emittedTextInTurn = false;
	private pendingError: string | null = null;

	constructor(
		private readonly tuiLib: PiTuiModule,
		private readonly tui: PiTuiAltScreen,
		private readonly transcript: PiContainer,
		private readonly toolCards: ToolCardController,
		private readonly t: TranslateFn,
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
		this.pendingError = null;
	}

	private flushPendingError(): void {
		const errMsg = this.pendingError;
		if (!errMsg) return;
		this.pendingError = null;
		this.renderErrorCard(errMsg);
		this.onTurnError?.(errMsg);
	}

	renderErrorCard(rawError: string): void {
		const clean = (rawError || this.t("unknownError")).trim().slice(0, 400);
		const hint = classifyProviderError(clean, this.t);
		const lines = [
			`${c.err("✕")} ${c.bold(this.t("requestFailedTitle"))}`,
			c.toolError(clean),
		];
		if (hint) lines.push(c.warn(hint));
		const retryHint = this.hasFallbackModel?.() ? this.t("retryHintWithFallback") : this.t("retryHint");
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
					this.pendingError = msg.errorMessage || this.t("providerEmptyError");
					this.tui.requestRender();
					return;
				}
				if (msg.stopReason === "aborted" && !hadText) {
					this.onNotice?.(this.t("generationAborted"), "warn");
				}
			}
			this.tui.requestRender();
			return;
		}
		if (event.type === "agent_end") {
			if (event.willRetry === false) this.flushPendingError();
			this.tui.requestRender();
			return;
		}
		if (event.type === "auto_retry_start") {
			this.pendingError = null;
			const attempt = event.attempt ?? 1;
			const max = event.maxAttempts ?? 1;
			const secs = Math.max(1, Math.ceil((event.delayMs ?? 1000) / 1000));
			const errText = event.errorMessage ? this.t("retryErrorDetail", { error: event.errorMessage.slice(0, 80) }) : "";
			this.setStatusText(this.t("retryStatus", { attempt, max, secs }));
			this.onNotice?.(this.t("retryScheduledNotice", { secs, attempt, max, detail: errText }), "warn");
			this.tui.requestRender();
			return;
		}
		if (event.type === "auto_retry_end") {
			this.setStatusText("");
			if (event.success === false) {
				this.flushPendingError();
				const attempts = event.attempt ?? 0;
				this.onNotice?.(this.t("retryExhaustedNotice", { attempts }), "err");
			} else {
				this.pendingError = null;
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
			const result = event.result;
			this.toolCards.finishTool(
				event.toolCallId,
				Boolean(event.isError),
				typeof result === "string" || (result && "content" in result) ? result : undefined,
			);
		}
	}
}
