import type { PiInput, PiTuiModule } from "../../agent/pi-bridge.js";
import type { AskTableResult, AskTableRow, AskTableVerdict } from "../../core/ask-schema.js";
import type { LanguageCode } from "../../core/types.js";
import { askT } from "./i18n.js";
import { hintsLine, type AskTheme } from "./screens.js";

const MAX_ROWS = 12;
const GLYPH: Record<AskTableVerdict, string> = {
	approve: "✓",
	reject: "✗",
	question: "?",
	pending: "…",
};
const VERDICT_KEYS: readonly AskTableVerdict[] = ["approve", "reject", "question", "pending"];
const POINTER = "❯";

export class TableComponent {
	private readonly verdicts: Array<AskTableVerdict | null>;
	private readonly notes: string[];
	private cursor = 0;
	private noteTarget = 0;
	private readonly input: PiInput;
	private flash = "";
	private pendingSubmit = false;

	constructor(
		private readonly title: string | undefined,
		private readonly intro: string | undefined,
		private readonly rows: AskTableRow[],
		private readonly tuiLib: PiTuiModule,
		private readonly theme: AskTheme,
		private readonly lang: LanguageCode,
		private readonly done: (r: AskTableResult | null) => void,
	) {
		this.verdicts = rows.map(() => null);
		this.notes = rows.map(() => "");
		this.input = new tuiLib.Input({ prompt: "", placeholderStyle: (s) => theme.dim(s) });
		this.input.focused = true;
	}

	private get onNoteRow(): boolean {
		return this.cursor === this.rows.length;
	}
	private get onSubmitRow(): boolean {
		return this.cursor === this.rows.length + 1;
	}

	private mark(v: AskTableVerdict): void {
		this.verdicts[this.cursor] = this.verdicts[this.cursor] === v ? null : v;
		this.flash = "";
		this.pendingSubmit = false;
	}

	private submit(): void {
		const unmarked = this.verdicts.filter((v) => !v).length;
		if (unmarked > 0 && !this.pendingSubmit) {
			this.pendingSubmit = true;
			this.flash = askT(this.lang, "flash.markedall", { n: unmarked });
			return;
		}
		this.done({
			rows: this.rows.map((r, i) => {
				const note = (this.notes[i] ?? "").trim();
				return {
					row: r.label,
					verdict: this.verdicts[i] ?? null,
					...(note ? { note } : {}),
				};
			}),
			cancelled: false,
		});
	}

	handleInput(data: string): void {
		if (this.tuiLib.matchesKey(data, "escape")) {
			if (this.onNoteRow && this.input.getValue().length > 0) {
				this.input.setValue("");
				this.flash = askT(this.lang, "flash.escagain");
				this.pendingSubmit = false;
			} else {
				this.done(null);
			}
			return;
		}
		if (this.onNoteRow) {
			if (this.tuiLib.matchesKey(data, "enter")) {
				this.notes[this.noteTarget] = this.input.getValue();
				this.flash = "";
				this.cursor = this.noteTarget;
				return;
			}
			if (this.tuiLib.matchesKey(data, "up")) {
				this.cursor = Math.max(0, this.noteTarget);
				return;
			}
			if (this.tuiLib.matchesKey(data, "down")) {
				this.cursor = this.rows.length + 1;
				return;
			}
			this.flash = "";
			this.pendingSubmit = false;
			this.input.handleInput(data);
			return;
		}
		if (this.tuiLib.matchesKey(data, "up")) {
			this.flash = "";
			this.cursor = Math.max(0, this.cursor - 1);
			return;
		}
		if (this.tuiLib.matchesKey(data, "down")) {
			this.flash = "";
			this.cursor = Math.min(this.rows.length + 1, this.cursor + 1);
			return;
		}
		if (this.onSubmitRow) {
			if (this.tuiLib.matchesKey(data, "enter")) this.submit();
			return;
		}
		for (let d = 1; d <= 4; d++) {
			if (this.tuiLib.matchesKey(data, String(d))) {
				const verdict = VERDICT_KEYS[d - 1];
				if (verdict) this.mark(verdict);
				return;
			}
		}
		if (this.tuiLib.matchesKey(data, "enter")) {
			this.noteTarget = this.cursor;
			this.input.setValue(this.notes[this.cursor] ?? "");
			this.cursor = this.rows.length;
			this.flash = "";
			return;
		}
		if (data.length === 1 && data >= " ") this.flash = askT(this.lang, "flash.notehint");
	}

	private verdictStyle(v: AskTableVerdict | null | undefined): string {
		if (!v) return this.theme.dim(" ");
		const glyph = GLYPH[v];
		if (v === "approve") return this.theme.success(glyph);
		if (v === "reject") return this.theme.error(glyph);
		if (v === "question") return this.theme.warning(glyph);
		return this.theme.dim(glyph);
	}

	render(width: number): string[] {
		const lines: string[] = [];
		if (this.title) lines.push(this.theme.accentBold(this.title));
		if (this.intro) lines.push(this.theme.muted(this.intro));
		const start = Math.max(0, Math.min(this.cursor - MAX_ROWS + 1, this.rows.length - MAX_ROWS));
		if (start > 0) lines.push(`  ${this.theme.dim(askT(this.lang, "scroll.up", { n: start }))}`);
		const end = Math.min(this.rows.length, start + MAX_ROWS);
		for (let i = start; i < end; i++) {
			const r = this.rows[i]!;
			const active = this.cursor === i;
			const marker = `${active ? this.theme.accent(POINTER) : " "} `;
			const label = active ? this.theme.accentBold(r.label) : r.label;
			lines.push(`${marker}${this.verdictStyle(this.verdicts[i])} ${label}`);
			if (r.description) lines.push(`    ${this.theme.muted(r.description)}`);
		}
		if (end < this.rows.length) {
			lines.push(`  ${this.theme.dim(askT(this.lang, "scroll.down", { n: this.rows.length - end }))}`);
		}
		const noteActive = this.onNoteRow;
		const noteMarker = `${noteActive ? this.theme.accent(POINTER) : " "} `;
		const targetRow = this.rows[this.noteTarget]?.label ?? "";
		const ph = askT(this.lang, "ph.table.note", { row: this.tuiLib.truncateToWidth(targetRow, 16, "…") });
		const noteBody =
			this.input.getValue().length > 0
				? (this.input.render(Math.max(8, width - 4))[0] ?? "")
				: `${this.tuiLib.CURSOR_MARKER}${this.theme.dim(ph)}`;
		lines.push(`${noteMarker}✎ ${noteBody}`);

		const submitActive = this.onSubmitRow;
		const submitMarker = `${submitActive ? this.theme.accent(POINTER) : " "} `;
		const submitLabel = submitActive ? this.theme.accentBold(askT(this.lang, "submit.label")) : askT(this.lang, "submit.label");
		const unmarked = this.verdicts.filter((v) => !v).length;
		const unmarkedText = unmarked ? this.theme.warning(` ⚠ ${askT(this.lang, "review.unanswered.count", { n: unmarked })}`) : "";
		lines.push(`${submitMarker}${submitLabel}${unmarkedText}`);
		if (this.flash) lines.push(this.theme.warning(this.flash));
		lines.push("");
		lines.push(...hintsLine(this.theme, this.lang, "table"));
		return lines;
	}
}
