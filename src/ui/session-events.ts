import type {
	PiContainer,
	PiMarkdown,
	PiSessionEvent,
	PiTuiAltScreen,
	PiTuiModule,
} from "../agent/pi-bridge.js";
import { createMarkdownTheme } from "./theme.js";
import type { ToolCardController } from "./tool-cards.js";

export class SessionStreamController {
	private pendingStreamText = "";
	private streamingComponent: PiMarkdown | null = null;

	constructor(
		private readonly tuiLib: PiTuiModule,
		private readonly tui: PiTuiAltScreen,
		private readonly transcript: PiContainer,
		private readonly toolCards: ToolCardController,
		private readonly t: (key: string) => string,
		private readonly setStatusText: (text: string) => void,
	) {}

	reset(): void {
		this.pendingStreamText = "";
		this.streamingComponent = null;
	}

	handleEvent(event: PiSessionEvent): void {
		if (event.type === "message_start" && event.message?.role === "assistant") {
			this.reset();
		} else if (event.type === "message_update") {
			const ae = event.assistantMessageEvent;
			if (ae?.type === "text_delta") {
				const delta = ae.delta ?? "";
				if (!this.streamingComponent) {
					if (!delta.trim()) return;
					this.transcript.addChild(new this.tuiLib.Spacer(1));
					this.streamingComponent = new this.tuiLib.Markdown("", 1, 0, createMarkdownTheme());
					this.transcript.addChild(this.streamingComponent);
				}
				this.pendingStreamText += delta;
				this.streamingComponent.setText(this.pendingStreamText);
				this.tui.requestRender();
			} else if (ae?.type === "thinking_start") {
				this.setStatusText(this.t("thinking"));
				this.tui.requestRender();
			} else if (ae?.type === "thinking_end") {
				this.setStatusText("");
				this.tui.requestRender();
			}
		} else if (event.type === "message_end") {
			this.reset();
			this.setStatusText("");
			this.tui.requestRender();
		} else if (event.type === "tool_execution_start") {
			this.toolCards.startTool(event.toolCallId, event.toolName ?? "", event.args);
		} else if (event.type === "tool_execution_end") {
			this.toolCards.finishTool(event.toolCallId, Boolean(event.isError), event.result);
		}
	}
}
