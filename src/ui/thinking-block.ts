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

function findTrimBounds(text: string): { start: number; end: number } {
	let start = 0;
	let end = text.length;
	while (start < end && /\s/.test(text[start]!)) start++;
	while (end > start && /\s/.test(text[end - 1]!)) end--;
	return { start, end };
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
		if (start < end) {
			const code = text.charCodeAt(start);
			if (code >= 0xdc00 && code <= 0xdfff) start++;
		}
	}
	if (start === 0) {
		while (start < end && /\s/.test(text[start]!)) start++;
	}
	return text.slice(start, end);
}

function findNextLineBreak(text: string, from: number, limit: number): { index: number; len: number } | null {
	for (let i = from; i < limit; i++) {
		const code = text.charCodeAt(i);
		if (code === 10) return { index: i, len: 1 };
		if (code === 13) {
			return { index: i, len: i + 1 < limit && text.charCodeAt(i + 1) === 10 ? 2 : 1 };
		}
	}
	return null;
}

interface ThinkingWrapCache {
	width: number;
	baseStart: number;
	committedEnd: number;
	lastEnd: number;
	committedStyledLines: string[];
	tailStyledLines: string[];
}

interface ThinkingBlockState {
	text: string;
	startedAt: number | null;
	endedAt: number | null;
	streaming: boolean;
	cleanedLabel: "cleaned" | "stripped" | null;
	expandedOverride: boolean | null;
	wrapCache: ThinkingWrapCache | null;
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

	private wrapLineSegment(segment: string, width: number): string[] {
		if (!segment.trim()) return [""];
		return new this.tuiLib.Text(segment, 0, 0).render(width);
	}

	private styleBodyLine(line: string): string {
		return `  ${c.subtle("│")} ${c.italic(c.muted(line))}`;
	}

	private ensureFullStyledCache(
		state: ThinkingBlockState,
		bodyWidth: number,
		start: number,
		end: number,
	): ThinkingWrapCache {
		let cache = state.wrapCache;
		if (
			!cache ||
			cache.width !== bodyWidth ||
			cache.baseStart !== start ||
			cache.committedEnd < start ||
			cache.committedEnd > end
		) {
			cache = {
				width: bodyWidth,
				baseStart: start,
				committedEnd: start,
				lastEnd: -1,
				committedStyledLines: [],
				tailStyledLines: [],
			};
			state.wrapCache = cache;
		}
		if (cache.lastEnd === end) return cache;

		let segStart = cache.committedEnd;
		while (true) {
			const br = findNextLineBreak(state.text, segStart, end);
			if (!br) break;
			const seg = state.text.slice(segStart, br.index);
			for (const ln of this.wrapLineSegment(seg, bodyWidth)) {
				cache.committedStyledLines.push(this.styleBodyLine(ln));
			}
			segStart = br.index + br.len;
		}
		cache.committedEnd = segStart;

		const tailSeg = state.text.slice(cache.committedEnd, end);
		cache.tailStyledLines = this.wrapLineSegment(tailSeg, bodyWidth).map((ln) => this.styleBodyLine(ln));
		cache.lastEnd = end;
		return cache;
	}

	private renderBlockLines(state: ThinkingBlockState, width: number): string[] {
		const mode = this.getDisplayMode();
		if (mode === "hidden" && state.expandedOverride === null) {
			return [];
		}

		const w = Math.max(20, width);
		const bounds = findTrimBounds(state.text);
		const charCount = bounds.end - bounds.start;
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

		const isExpanded = state.expandedOverride !== null ? state.expandedOverride : mode === "expanded";
		if (!state.streaming && !isExpanded) {
			const hint = c.subtle(`(${this.t("thinkingHiddenHint")})`);
			return [`  ${c.subtle("▸")} ${c.muted(this.t("thinkingDone"))}${metaSuffix} ${hint}`];
		}

		const headerText = state.streaming
			? `  ${c.accent("◇")} ${c.muted(this.t("thinking"))}${metaSuffix}`
			: `  ${c.subtle("▾")} ${c.muted(this.t("thinkingDone"))}${metaSuffix}`;

		if (charCount === 0) return [headerText];

		const bodyWidth = Math.max(12, w - 6);
		if (!state.streaming || isExpanded) {
			const cache = this.ensureFullStyledCache(state, bodyWidth, bounds.start, bounds.end);
			return [headerText, ...cache.committedStyledLines, ...cache.tailStyledLines];
		}

		const body = tailSourceLines(
			state.text,
			STREAMING_TAIL_SOURCE_LINES,
			Math.max(STREAMING_TAIL_MIN_CHARS, STREAMING_TAIL_LINES * bodyWidth * 2),
		);
		if (!body) return [headerText];
		const wrapped = new this.tuiLib.Text(body, 0, 0).render(bodyWidth);
		const truncated = wrapped.length > STREAMING_TAIL_LINES;
		const visible = truncated ? wrapped.slice(wrapped.length - STREAMING_TAIL_LINES) : wrapped;

		const lines = [headerText];
		if (truncated) {
			lines.push(`  ${c.subtle("│ …")}`);
		}
		for (const ln of visible) {
			lines.push(this.styleBodyLine(ln));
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
			wrapCache: null,
			spacer: null,
			component: { invalidate() {}, render: () => [] },
		};

		const inner: PiComponent = {
			invalidate() {
				state.wrapCache = null;
			},
			render: (width: number) => this.renderBlockLines(state, width),
		};
		const region = new this.tuiLib.MouseRegion(inner, (ev) => {
			if (state.cleanedLabel === "stripped") return undefined;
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
				if (this.getDisplayMode() === "hidden" && state.expandedOverride === null) return [];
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

	applyGlobalMode(mode: ThinkingDisplayMode): void {
		for (const block of this.blocks) {
			block.expandedOverride = null;
			if (mode === "hidden") block.wrapCache = null;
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
			match.wrapCache = null;
			match.expandedOverride = null;
		}
		this.tui.requestRender();
	}

	clear(): void {
		for (const block of this.blocks) {
			block.wrapCache = null;
		}
		this.blocks.length = 0;
		this.activeBlock = null;
	}
}
