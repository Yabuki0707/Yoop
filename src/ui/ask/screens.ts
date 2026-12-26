import type { PiInput, PiTuiModule } from "../../agent/pi-bridge.js";
import type { AskOption, AskPageAnswer } from "../../core/ask-schema.js";
import type { LanguageCode } from "../../core/types.js";
import { c } from "../theme.js";
import { askT } from "./i18n.js";

export interface AskTheme {
	accent: (s: string) => string;
	accentBold: (s: string) => string;
	muted: (s: string) => string;
	dim: (s: string) => string;
	warning: (s: string) => string;
	success: (s: string) => string;
	error: (s: string) => string;
	selectedBg: (s: string) => string;
	text: (s: string) => string;
}

export function createAskTheme(): AskTheme {
	return {
		accent: c.brand,
		accentBold: c.brandBold,
		muted: c.muted,
		dim: c.subtle,
		warning: c.warn,
		success: c.ok,
		error: c.err,
		selectedBg: c.selectedBg,
		text: c.text,
	};
}

export interface AskPageOption extends AskOption {
	leads?: string | undefined;
}

export interface AskPage {
	question: string;
	intro?: string | undefined;
	options: AskPageOption[];
	multi: boolean;
}

const MAX_ROWS = 9;
const BADGE = "★";
const POINTER = "❯";

export abstract class PageWidget {
	readonly page: AskPage;
	cursor: number;
	flash = "";
	protected readonly input: PiInput;

	constructor(
		page: AskPage,
		protected readonly tuiLib: PiTuiModule,
		protected readonly theme: AskTheme,
		protected readonly lang: LanguageCode,
	) {
		this.page = page;
		const rec = page.options.findIndex((o) => o.recommended);
		this.cursor = rec >= 0 ? rec : 0;
		this.input = new tuiLib.Input({ prompt: "", placeholderStyle: (s) => theme.dim(s) });
		this.input.focused = true;
	}

	get text(): string {
		return this.input.getValue();
	}

	clearText(): void {
		this.input.setValue("");
	}

	reset(): void {
		this.clearText();
		const rec = this.page.options.findIndex((o) => o.recommended);
		this.cursor = rec >= 0 ? rec : 0;
		this.clearSelection();
		this.flash = "";
	}

	protected abstract hasSelection(): boolean;
	protected abstract toggleSelection(): void;
	protected abstract clearSelection(): void;
	protected abstract buildOptionAnswer(note?: string): AskPageAnswer;
	protected abstract markFor(i: number): string;
	protected abstract checkboxFor(i: number): string;

	handleInput(data: string): void {
		const onInputRow = this.cursor === this.page.options.length;
		for (let d = 1; d <= 9; d++) {
			if (this.tuiLib.matchesKey(data, String(d))) {
				if (onInputRow || this.text.length > 0 || d > this.page.options.length) {
					this.flash = "";
					this.input.handleInput(data);
					return;
				}
				this.flash = "";
				this.cursor = d - 1;
				return;
			}
		}
		if (this.tuiLib.matchesKey(data, "up")) {
			this.flash = "";
			this.cursor = Math.max(0, this.cursor - 1);
			return;
		}
		if (this.tuiLib.matchesKey(data, "down")) {
			this.flash = "";
			this.cursor = Math.min(this.page.options.length, this.cursor + 1);
			return;
		}
		if (this.tuiLib.matchesKey(data, "space") && !onInputRow && this.text.length === 0) {
			this.flash = "";
			this.toggleSelection();
			return;
		}
		this.flash = "";
		this.input.handleInput(data);
	}

	confirm(): AskPageAnswer | null {
		const text = this.text.trim();
		if (this.hasSelection()) {
			return this.buildOptionAnswer(text || undefined);
		}
		if (text) return { kind: "other", answer: text };
		return null;
	}

	private placeholder(): string {
		return askT(this.lang, this.hasSelection() ? "ph.note" : "ph.other");
	}

	render(width: number): string[] {
		const inner = Math.max(20, width);
		const lines: string[] = [];
		lines.push(...new this.tuiLib.Text(this.theme.accentBold(this.page.question), 0, 0).render(inner));
		if (this.page.intro) {
			lines.push(...new this.tuiLib.Text(this.theme.muted(this.page.intro), 0, 0).render(inner));
			lines.push("");
		}

		const rows = this.page.options.length + 1;
		const start = Math.max(0, Math.min(this.cursor - MAX_ROWS + 1, rows - MAX_ROWS));
		if (start > 0) lines.push(`  ${this.theme.dim(askT(this.lang, "scroll.up", { n: start }))}`);
		const end = Math.min(rows, start + MAX_ROWS);
		for (let i = start; i < end; i++) {
			const active = this.cursor === i;
			const marker = `${active ? this.theme.accent(POINTER) : " "} `;
			if (i === this.page.options.length) {
				const prefix = this.placeholder();
				const body =
					this.text.length > 0
						? (this.input.render(Math.max(8, inner - 2 - this.tuiLib.visibleWidth(prefix)))[0] ?? "")
						: `${this.tuiLib.CURSOR_MARKER}${this.theme.dim(askT(this.lang, "ph.hint"))}`;
				lines.push(`${marker}${this.theme.dim(prefix)}${body}`);
				continue;
			}
			const o = this.page.options[i]!;
			const mark = this.markFor(i);
			let head = active ? this.theme.accentBold(o.label) : o.label;
			if (o.recommended) {
				head += ` ${this.theme.accent(BADGE)}${this.theme.dim(` ${askT(this.lang, "badge.recommended")}`)}`;
			}
			if (mark) {
				lines.push(`${marker}${mark}${head}`);
			} else {
				const num = this.theme.dim(`${i + 1}. `);
				lines.push(`${marker}${this.checkboxFor(i)}${num}${head}`);
			}
			if (o.description) lines.push(`    ${this.theme.muted(o.description)}`);
			if (o.leads) lines.push(`    ${this.theme.dim(o.leads)}`);
		}
		if (end < rows) lines.push(`  ${this.theme.dim(askT(this.lang, "scroll.down", { n: rows - end }))}`);
		if (this.flash) lines.push(this.theme.warning(this.flash));
		return lines;
	}
}

export class SingleChoiceWidget extends PageWidget {
	private selected: number | null = null;

	protected hasSelection(): boolean {
		return this.selected !== null;
	}
	protected toggleSelection(): void {
		this.selected = this.selected === this.cursor ? null : this.cursor;
	}
	protected clearSelection(): void {
		this.selected = null;
	}
	protected buildOptionAnswer(note?: string): AskPageAnswer {
		const opt = this.page.options[this.selected!]!;
		return { kind: "option", answer: opt.label, ...(note ? { note } : {}) };
	}
	protected markFor(i: number): string {
		return this.selected === i ? `${this.theme.accent("✓")}  ` : "";
	}
	protected checkboxFor(): string {
		return "";
	}
}

export class MultiChoiceWidget extends PageWidget {
	private checks: boolean[];

	constructor(page: AskPage, tuiLib: PiTuiModule, theme: AskTheme, lang: LanguageCode) {
		super(page, tuiLib, theme, lang);
		this.checks = page.options.map(() => false);
	}

	protected hasSelection(): boolean {
		return this.checks.some(Boolean);
	}
	protected toggleSelection(): void {
		this.checks[this.cursor] = !this.checks[this.cursor];
	}
	protected clearSelection(): void {
		this.checks = this.page.options.map(() => false);
	}
	protected buildOptionAnswer(note?: string): AskPageAnswer {
		const selected = this.page.options.filter((_, i) => this.checks[i]).map((o) => o.label);
		return { kind: "option", answer: selected.join(", "), selected, ...(note ? { note } : {}) };
	}
	protected markFor(i: number): string {
		return this.checks[i] ? `${this.theme.accent("[✓]")} ` : "";
	}
	protected checkboxFor(i: number): string {
		return this.checks[i] ? "" : `${this.theme.muted("[ ]")} `;
	}
}

export function createPageWidget(
	page: AskPage,
	tuiLib: PiTuiModule,
	theme: AskTheme,
	lang: LanguageCode,
): PageWidget {
	return page.multi
		? new MultiChoiceWidget(page, tuiLib, theme, lang)
		: new SingleChoiceWidget(page, tuiLib, theme, lang);
}

export function escOrClear(w: PageWidget, lang: LanguageCode): "cleared" | "cancel" {
	if (w.text.length > 0) {
		w.clearText();
		w.flash = askT(lang, "flash.escagain");
		return "cleared";
	}
	return "cancel";
}

export function hintsLine(
	theme: AskTheme,
	lang: LanguageCode,
	mode: "single" | "multi" | "form-single" | "form-multi" | "tree" | "table",
	keyCount = 9,
): string[] {
	if (mode === "table") return [theme.dim(askT(lang, "hint.table"))];
	const n = Math.min(Math.max(keyCount, 1), 9);
	const lines = [theme.dim(askT(lang, mode === "multi" || mode === "form-multi" ? "hint.multi" : "hint.single", { n }))];
	if (mode === "form-single" || mode === "form-multi") lines.push(theme.dim(askT(lang, "hint.form")));
	if (mode === "tree") lines.push(theme.dim(askT(lang, "hint.tree")));
	return lines;
}
