import type {
	PiKeyHelpers,
	PiMouseEvent,
	PiSelectItem,
	PiSelectList,
	PiSelectListTheme,
} from "../agent/pi-bridge.js";
import { createNavKeyDeduper } from "./key-dedup.js";
import { c, selectedRowBg as defaultSelectedRowBg } from "./theme.js";

const PRIMARY_GAP = 2;
const MIN_PRIMARY_WIDTH = 14;
const MAX_PRIMARY_WIDTH = 42;
const MIN_DESC_WIDTH = 8;

const stripAnsi = (s: string): string => s.replace(/\x1b\[[0-9;]*m/g, "");
const singleLine = (s: string): string => s.replace(/[\r\n]+/g, " ").trim();

export interface OptionListHelpers {
	visibleWidth?: ((s: string) => number) | undefined;
	truncateToWidth?: ((s: string, width: number, ellipsis: string) => string) | undefined;
	matchesKey?: ((data: string, key: string) => boolean) | undefined;
	isKeyRepeat?: ((data: string) => boolean) | undefined;
	keyHelpers?: PiKeyHelpers | undefined;
	selectedRowBg?: ((s: string) => string) | undefined;
	dedupWindowMs?: number | undefined;
	nowFn?: (() => number) | undefined;
}

export class OptionList implements PiSelectList {
	capturesViewportInput = true;
	onSelect?: ((item: PiSelectItem<string>) => void) | undefined;
	onCancel?: (() => void) | undefined;
	onSelectionChange?: ((item: PiSelectItem<string>) => void) | undefined;

	private readonly allItems: Array<PiSelectItem<string>>;
	private filteredItems: Array<PiSelectItem<string>>;
	private selectedIndex = 0;
	private mousePressedIndex: number | undefined;
	private readonly maxVisible: number;
	private readonly theme: PiSelectListTheme;
	private readonly widthFn: (s: string) => number;
	private readonly truncateFn: (s: string, w: number, ellipsis: string) => string;
	private readonly matchesKeyFn: ((data: string, key: string) => boolean) | undefined;
	private readonly keys: PiKeyHelpers | undefined;
	private readonly rowBg: (s: string) => string;
	private readonly isDuplicateNav: (data: string) => boolean;

	constructor(
		items: Array<PiSelectItem<string>>,
		maxVisible: number,
		theme: PiSelectListTheme,
		helpers: OptionListHelpers,
		private readonly noMatchText: string,
	) {
		this.allItems = [...items];
		this.filteredItems = [...items];
		this.maxVisible = Math.max(1, maxVisible);
		this.theme = theme;
		this.widthFn = helpers.visibleWidth ?? ((s) => stripAnsi(s).length);
		this.truncateFn = helpers.truncateToWidth ?? ((s, w, ell) => {
			if (stripAnsi(s).length <= w) return s;
			return `${s.slice(0, Math.max(0, w - ell.length))}${ell}`;
		});
		this.matchesKeyFn = helpers.matchesKey;
		this.keys = helpers.keyHelpers;
		this.rowBg = helpers.selectedRowBg ?? defaultSelectedRowBg;
		this.isDuplicateNav = createNavKeyDeduper({
			windowMs: helpers.dedupWindowMs ?? 24,
			nowFn: helpers.nowFn,
			matchesKey: helpers.matchesKey,
			keyHelpers: helpers.keyHelpers,
			isKeyRepeat: helpers.isKeyRepeat,
		});
	}

	invalidate(): void {}

	setFilter(filter: string): void {
		const q = filter.trim().toLowerCase();
		this.filteredItems = q
			? this.allItems.filter((it) => `${it.label} ${it.description ?? ""} ${it.value}`.toLowerCase().includes(q))
			: [...this.allItems];
		this.selectedIndex = 0;
	}

	setSelectedIndex(index: number): void {
		if (this.filteredItems.length === 0) {
			this.selectedIndex = 0;
			return;
		}
		this.selectedIndex = Math.max(0, Math.min(index, this.filteredItems.length - 1));
	}

	getSelectedItem(): PiSelectItem<string> | null {
		return this.filteredItems[this.selectedIndex] ?? null;
	}

	private getVisibleRange(): { startIndex: number; endIndex: number } {
		const len = this.filteredItems.length;
		const startIndex = Math.max(
			0,
			Math.min(this.selectedIndex - Math.floor(this.maxVisible / 2), Math.max(0, len - this.maxVisible)),
		);
		return {
			startIndex,
			endIndex: Math.min(startIndex + this.maxVisible, len),
		};
	}

	private notifyChange(): void {
		const item = this.filteredItems[this.selectedIndex];
		if (item) this.onSelectionChange?.(item);
	}

	handleMouse(event: PiMouseEvent): { handled: boolean; render?: boolean } | undefined {
		const len = this.filteredItems.length;
		if (len === 0) return undefined;
		if (event.type === "wheel" && typeof event.wheelDelta === "number" && event.wheelDelta !== 0) {
			const delta = event.wheelDelta < 0 ? -1 : 1;
			const prev = this.selectedIndex;
			this.selectedIndex = Math.max(0, Math.min(len - 1, prev + delta));
			if (this.selectedIndex !== prev) this.notifyChange();
			return { handled: true, render: this.selectedIndex !== prev };
		}
		if (event.button !== "left" || (event.type !== "press" && event.type !== "click")) return undefined;
		if (typeof event.y !== "number") return undefined;
		const { startIndex, endIndex } = this.getVisibleRange();
		const idx = startIndex + event.y;
		if (idx < startIndex || idx >= endIndex) return undefined;
		if (event.type === "press") {
			this.mousePressedIndex = idx;
			if (this.selectedIndex !== idx) {
				this.selectedIndex = idx;
				this.notifyChange();
			}
			return { handled: true, render: true };
		}
		const targetIdx = this.mousePressedIndex ?? idx;
		this.mousePressedIndex = undefined;
		this.selectedIndex = targetIdx;
		const item = this.filteredItems[this.selectedIndex];
		if (item) this.onSelect?.(item);
		return { handled: true };
	}

	private isKey(data: string, name: "up" | "down" | "pageUp" | "pageDown" | "enter" | "escape"): boolean {
		if (this.matchesKeyFn && this.keys) {
			return this.matchesKeyFn(data, this.keys[name]);
		}
		if (name === "up") return data === "\x1b[A" || data === "\x1b[1;1A";
		if (name === "down") return data === "\x1b[B" || data === "\x1b[1;1B";
		if (name === "pageUp") return data === "\x1b[5~";
		if (name === "pageDown") return data === "\x1b[6~";
		if (name === "enter") return data === "\r" || data === "\n";
		return data === "\x1b";
	}

	handleInput(keyData: string): void {
		const len = this.filteredItems.length;
		if (keyData === "\x03") return;
		if (this.isDuplicateNav(keyData)) return;
		if (this.isKey(keyData, "escape")) {
			this.onCancel?.();
			return;
		}
		if (len === 0) return;

		if (this.isKey(keyData, "up")) {
			this.selectedIndex = this.selectedIndex === 0 ? len - 1 : this.selectedIndex - 1;
			this.notifyChange();
		} else if (this.isKey(keyData, "down")) {
			this.selectedIndex = this.selectedIndex === len - 1 ? 0 : this.selectedIndex + 1;
			this.notifyChange();
		} else if (this.isKey(keyData, "pageUp")) {
			const next = Math.max(0, this.selectedIndex - this.maxVisible);
			if (next !== this.selectedIndex) {
				this.selectedIndex = next;
				this.notifyChange();
			}
		} else if (this.isKey(keyData, "pageDown")) {
			const next = Math.min(len - 1, this.selectedIndex + this.maxVisible);
			if (next !== this.selectedIndex) {
				this.selectedIndex = next;
				this.notifyChange();
			}
		} else if (this.isKey(keyData, "enter")) {
			const item = this.filteredItems[this.selectedIndex];
			if (item) this.onSelect?.(item);
		}
	}

	private computePrimaryWidth(totalWidth: number): number {
		const widest = this.filteredItems.reduce(
			(maxW, it) => Math.max(maxW, this.widthFn(it.label || it.value) + PRIMARY_GAP),
			MIN_PRIMARY_WIDTH,
		);
		const hardMax = Math.max(MIN_PRIMARY_WIDTH, Math.min(MAX_PRIMARY_WIDTH, Math.floor(totalWidth * 0.62)));
		return Math.min(widest, hardMax);
	}

	render(width: number): string[] {
		const w = Math.max(20, width);
		if (this.filteredItems.length === 0) {
			return [this.theme.noMatch(`  ${this.noMatchText}`)];
		}

		const lines: string[] = [];
		const { startIndex, endIndex } = this.getVisibleRange();
		const primaryColW = this.computePrimaryWidth(w - 4);

		for (let i = startIndex; i < endIndex; i++) {
			const item = this.filteredItems[i]!;
			const isSelected = i === this.selectedIndex;
			const rawLabel = item.label || item.value;
			const desc = item.description ? singleLine(item.description) : "";

			const prefixPlain = isSelected ? "▌ " : "  ";
			const prefixStyled = isSelected ? this.theme.selectedPrefix(prefixPlain) : prefixPlain;
			const contentAvail = Math.max(6, w - this.widthFn(prefixPlain) - 1);

			let rowBody = "";
			if (desc && w >= 42) {
				const labelMax = Math.max(8, Math.min(primaryColW - PRIMARY_GAP, contentAvail - MIN_DESC_WIDTH - PRIMARY_GAP));
				const labelText = this.truncateFn(rawLabel, labelMax, "…");
				const labelW = this.widthFn(labelText);
				const colPad = Math.max(PRIMARY_GAP, primaryColW - labelW);
				const descAvail = contentAvail - labelW - colPad;
				if (descAvail >= MIN_DESC_WIDTH) {
					const descText = this.truncateFn(desc, descAvail, "…");
					const styledLabel = isSelected ? c.optionSelectedText(labelText) : c.optionText(labelText);
					const styledDesc = isSelected ? c.optionSelectedDesc(descText) : this.theme.description(descText);
					rowBody = `${styledLabel}${" ".repeat(colPad)}${styledDesc}`;
				} else {
					const labelOnly = this.truncateFn(rawLabel, contentAvail, "…");
					rowBody = isSelected ? c.optionSelectedText(labelOnly) : c.optionText(labelOnly);
				}
			} else {
				const labelOnly = this.truncateFn(rawLabel, contentAvail, "…");
				rowBody = isSelected ? c.optionSelectedText(labelOnly) : c.optionText(labelOnly);
			}

			const usedW = this.widthFn(prefixPlain) + this.widthFn(rowBody);
			const rightPad = Math.max(0, w - usedW);
			const line = `${prefixStyled}${rowBody}${" ".repeat(rightPad)}`;
			lines.push(isSelected ? this.rowBg(line) : line);
		}

		if (startIndex > 0 || endIndex < this.filteredItems.length) {
			const arrows = `${startIndex > 0 ? "▲" : " "}${endIndex < this.filteredItems.length ? "▼" : " "}`;
			const info = ` ${arrows} ${this.selectedIndex + 1}/${this.filteredItems.length}`;
			const pad = Math.max(0, w - this.widthFn(info));
			lines.push(`${" ".repeat(pad)}${this.theme.scrollInfo(info)}`);
		}

		return lines;
	}
}
