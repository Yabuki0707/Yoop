import type {
	PiComponent,
	PiContainer,
	PiTuiAltScreen,
	PiTuiModule,
} from "../agent/pi-bridge.js";
import type { ThinkingCleanEntryUpdate } from "../agent/thinking-clean.js";
import type { TranslateFn } from "../core/i18n.js";
import type { ThinkingDisplayMode } from "../core/types.js";
import { c } from "./theme.js";

const STREAMING_TAIL_LINES = 10;
const STREAMING_TAIL_SOURCE_LINES = STREAMING_TAIL_LINES * 2;
const STREAMING_TAIL_MIN_CHARS = 2048;

function trimmedLength(text: string): number {
	let start = 0;
	let end = text.length;
	while (start < end && /\s/.test(text[start]!)) start++;
	while (end > start && /\s/.test(text[end - 1]!)) end--;
	return end - start;
}

function tailSourceLines(text: string, maxLines: number, maxChars: number): string {
	let end = text.length;
	while (end > 0 && /\s/.test(text[end - 1]!)) end--;
	let start = end;
	let newlines = 0;
	while (start > 0) {
		start--;
		if (text[start] === "\n") {
			newlines++;
			if (newlines >= maxLines) {
				start++;
				break;
			}
		}
	}
	if (end - start > maxChars) {
		start = end - maxChars;
	}
	if (start === 0) {
		while (start < end && /\s/.test(text[start]!)) start++;
	}
	return text.slice(start, end);
}

interface ThinkingBlockState {
	text: string;
	startedAt: number | null;
	endedAt: number | null;
	streaming: boolean;
	cleanedLabel: "cleaned" | "stripped" | null;
	expandedOverride: boolean | null;
	spacer: PiComponent | null;
	component: PiComponent;
}

export class ThinkingBlockController {
	private readonly blocks: ThinkingBlockState[] = [];
	private activeBlock: ThinkingBlockState | null = null;

	constructor(
		private readonly tuiLib: PiTuiModule,
		private readonly tui: PiTuiAltScreen,
		private readonly transcript: PiContainer,
		private readonly getDisplayMode: () => ThinkingDisplayMode,
		private readonly t: TranslateFn,
	) {}

	private renderBlockLines(state: ThinkingBlockState, width: number): string[] {
		const mode = this.getDisplayMode();
		if (!state.streaming && mode === "hidden" && state.expandedOverride === null) {
			return [];
		}
		if (state.streaming && mode === "hidden") {
			return [];
		}

		const w = Math.max(20, width);
		const charCount = trimmedLength(state.text);
		const secs =
			state.startedAt !== null
				? Math.max(1, Math.round(((state.endedAt ?? Date.now()) - state.startedAt) / 1000))
				: null;

		const metaParts: string[] = [];
		if (secs !== null) metaParts.push(`${secs}s`);
		if (state.cleanedLabel === "stripped") {
			metaParts.push(this.t("thinkingStripped"));
		} else if (charCount > 0) {
			metaParts.push(`${charCount}${this.t("chars")}`);
		}
		if (state.cleanedLabel === "cleaned") {
			metaParts.push(this.t("thinkingCleaned"));
		}
		const metaSuffix = metaParts.length > 0 ? c.subtle(` · ${metaParts.join(" · ")}`) : "";

		if (state.cleanedLabel === "stripped") {
			return [`  ${c.subtle("◇")} ${c.muted(this.t("thinkingDone"))}${metaSuffix}`];
		}

		const expanded = state.streaming
			? true
			: state.expandedOverride !== null
				? state.expandedOverride
				: mode === "expanded";

		if (!expanded) {
			const hint = c.subtle(`(${this.t("thinkingHiddenHint")})`);
			return [`  ${c.subtle("▸")} ${c.muted(this.t("thinkingDone"))}${metaSuffix} ${hint}`];
		}

		const headerText = state.streaming
			? `  ${c.accent("◇")} ${c.muted(this.t("thinking"))}${metaSuffix}`
			: `  ${c.subtle("▾")} ${c.muted(this.t("thinkingDone"))}${metaSuffix}`;

		const bodyWidth = Math.max(12, w - 6);
		const body = state.streaming
			? tailSourceLines(
					state.text,
					STREAMING_TAIL_SOURCE_LINES,
					Math.max(STREAMING_TAIL_MIN_CHARS, STREAMING_TAIL_LINES * bodyWidth * 2),
				)
			: state.text.trim();
		if (!body) return [headerText];
		const wrapped = new this.tuiLib.Text(body, 0, 0).render(bodyWidth);
		const visible =
			state.streaming && wrapped.length > STREAMING_TAIL_LINES
				? wrapped.slice(wrapped.length - STREAMING_TAIL_LINES)
				: wrapped;

		const lines = [headerText];
		if (state.streaming && wrapped.length > STREAMING_TAIL_LINES) {
			lines.push(`  ${c.subtle("│ …")}`);
		}
		for (const ln of visible) {
			lines.push(`  ${c.subtle("│")} ${c.italic(c.muted(ln))}`);
		}
		return lines;
	}

	private createAndMount(initialText: string, streaming: boolean, withDuration: boolean): ThinkingBlockState {
		const state: ThinkingBlockState = {
			text: initialText,
			startedAt: withDuration ? Date.now() : null,
			endedAt: streaming ? null : withDuration ? Date.now() : null,
			streaming,
			cleanedLabel: null,
			expandedOverride: null,
			spacer: null,
			component: { invalidate() {}, render: () => [] },
		};

		const inner: PiComponent = {
			invalidate() {},
			render: (width: number) => this.renderBlockLines(state, width),
		};
		const region = new this.tuiLib.MouseRegion(inner, (ev) => {
			if (state.streaming || state.cleanedLabel === "stripped") return undefined;
			if (ev.type !== "click" || ev.button !== "left") return undefined;
			const mode = this.getDisplayMode();
			const curExpanded = state.expandedOverride !== null ? state.expandedOverride : mode === "expanded";
			state.expandedOverride = !curExpanded;
			this.tui.requestRender();
			return { handled: true };
		});
		state.component = region;

		const spacer: PiComponent = {
			invalidate() {},
			render: () => {
				if (!state.streaming && this.getDisplayMode() === "hidden" && state.expandedOverride === null) return [];
				if (state.streaming && this.getDisplayMode() === "hidden") return [];
				return [""];
			},
		};
		state.spacer = spacer;

		this.blocks.push(state);
		this.transcript.addChild(spacer);
		this.transcript.addChild(region);
		return state;
	}

	startStreaming(): void {
		if (this.activeBlock?.streaming) return;
		this.activeBlock = this.createAndMount("", true, true);
		this.tui.requestRender();
	}

	appendDelta(delta: string): void {
		if (!delta) return;
		if (!this.activeBlock?.streaming) {
			this.activeBlock = this.createAndMount("", true, true);
		}
		this.activeBlock.text += delta;
		this.tui.requestRender();
	}

	finishStreaming(): void {
		if (!this.activeBlock?.streaming) return;
		this.activeBlock.streaming = false;
		this.activeBlock.endedAt = Date.now();
		if (!this.activeBlock.text.trim()) {
			this.activeBlock.cleanedLabel = null;
			this.activeBlock.expandedOverride = null;
		}
		this.activeBlock = null;
		this.tui.requestRender();
	}

	addHistoricalBlock(text: string): void {
		const trimmed = text.trim();
		if (!trimmed) return;
		this.createAndMount(trimmed, false, false);
	}

	applyGlobalMode(_mode: ThinkingDisplayMode): void {
		for (const block of this.blocks) {
			block.expandedOverride = null;
		}
		this.tui.requestRender();
	}

	applyCleanUpdates(updates: readonly ThinkingCleanEntryUpdate[]): void {
		if (updates.length === 0) return;
		const used = new Set<ThinkingBlockState>();
		for (const upd of updates) {
			const needle = upd.rawThinking.trim();
			const match = this.blocks.find((b) => !used.has(b) && b.text.trim() === needle);
			if (!match) continue;
			used.add(match);
			if (upd.cleanedThinking === null) {
				match.text = "";
				match.cleanedLabel = "stripped";
			} else {
				match.text = upd.cleanedThinking;
				match.cleanedLabel = "cleaned";
			}
			match.expandedOverride = null;
		}
		this.tui.requestRender();
	}

	clear(): void {
		this.blocks.length = 0;
		this.activeBlock = null;
	}
}
