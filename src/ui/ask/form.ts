import type { PiTuiModule } from "../../agent/pi-bridge.js";
import type { AskFormResult, AskPageAnswer } from "../../core/ask-schema.js";
import type { LanguageCode } from "../../core/types.js";
import { askT } from "./i18n.js";
import {
	createPageWidget,
	escOrClear,
	hintsLine,
	type AskPage,
	type AskTheme,
	type PageWidget,
} from "./screens.js";

const POINTER = "❯";

function answerKey(a: AskPageAnswer | null | undefined): string {
	if (!a) return "";
	return `${a.kind}|${a.answer}`;
}

export class FormComponent {
	private readonly widgets: PageWidget[];
	private readonly answers: Array<AskPageAnswer | null>;
	private tab = 0;
	private notice = "";
	private submitCursor = 0;

	constructor(
		private readonly pages: AskPage[],
		private readonly headers: string[],
		private readonly tuiLib: PiTuiModule,
		private readonly theme: AskTheme,
		private readonly lang: LanguageCode,
		private readonly done: (r: AskFormResult | null) => void,
	) {
		this.widgets = pages.map((p) => createPageWidget(p, tuiLib, theme, lang));
		this.answers = pages.map(() => null);
	}

	private setTab(i: number): void {
		this.tab = i;
		this.submitCursor = 0;
	}

	private confirmCurrent(): void {
		const i = this.tab;
		if (i >= this.pages.length) return;
		const w = this.widgets[i]!;
		const page = this.pages[i]!;
		const ans = w.confirm();
		if (!ans) {
			w.flash = askT(this.lang, page.multi ? "flash.needchoice" : "flash.needtext");
			return;
		}
		if (answerKey(this.answers[i]) !== answerKey(ans)) {
			let voided = 0;
			for (let j = i + 1; j < this.answers.length; j++) {
				if (this.answers[j]) {
					this.answers[j] = null;
					this.widgets[j]!.reset();
					voided++;
				}
			}
			this.notice = voided > 0 ? askT(this.lang, "notice.void", { n: voided }) : "";
		} else {
			this.notice = "";
		}
		this.answers[i] = ans;
		this.setTab(i < this.pages.length - 1 ? i + 1 : this.pages.length);
	}

	handleInput(data: string): void {
		if (this.tuiLib.matchesKey(data, "escape")) {
			const w = this.widgets[this.tab];
			if (w && escOrClear(w, this.lang) === "cleared") return;
			this.done(null);
			return;
		}
		if (this.tab < this.pages.length) {
			const w = this.widgets[this.tab]!;
			if (this.tuiLib.matchesKey(data, "enter")) {
				this.confirmCurrent();
				return;
			}
			if (this.tuiLib.matchesKey(data, "left") || this.tuiLib.matchesKey(data, "alt+left")) {
				if (this.tuiLib.matchesKey(data, "left") && w.text.length > 0) {
					w.handleInput(data);
					return;
				}
				this.notice = "";
				if (this.tab > 0) this.setTab(this.tab - 1);
				return;
			}
			if (this.tuiLib.matchesKey(data, "tab")) {
				this.notice = "";
				this.setTab((this.tab + 1) % (this.pages.length + 1));
				return;
			}
			w.handleInput(data);
			return;
		}
		if (this.tuiLib.matchesKey(data, "tab")) {
			this.notice = "";
			this.setTab(0);
			return;
		}
		if (this.tuiLib.matchesKey(data, "left") || this.tuiLib.matchesKey(data, "alt+left")) {
			this.notice = "";
			this.setTab(this.pages.length - 1);
			return;
		}
		if (this.tuiLib.matchesKey(data, "up") || this.tuiLib.matchesKey(data, "down")) {
			this.submitCursor = 1 - this.submitCursor;
			return;
		}
		if (this.tuiLib.matchesKey(data, "enter")) {
			if (this.submitCursor === 0) this.done({ answers: this.answers.slice(), cancelled: false });
			else this.done(null);
		}
	}

	render(width: number): string[] {
		const lines: string[] = [];
		const chips = this.pages.map((_, i) => {
			const text = `${i + 1} ${this.headers[i] ?? ""} ${this.answers[i] ? "✓" : "·"}`;
			return this.tab === i
				? this.theme.selectedBg(` ${text} `)
				: this.answers[i]
					? this.theme.success(text)
					: this.theme.muted(text);
		});
		const submit = askT(this.lang, "submit.label");
		chips.push(this.tab === this.pages.length ? this.theme.selectedBg(` ${submit} `) : this.theme.dim(submit));
		lines.push(chips.join("  "));
		lines.push("");
		if (this.notice) {
			lines.push(this.theme.warning(this.notice));
			lines.push("");
		}
		if (this.tab < this.pages.length) {
			const page = this.pages[this.tab]!;
			lines.push(...this.widgets[this.tab]!.render(width));
			lines.push("");
			lines.push(...hintsLine(this.theme, this.lang, page.multi ? "form-multi" : "form-single", page.options.length));
		} else {
			lines.push(this.theme.accentBold(askT(this.lang, "review.heading")));
			this.pages.forEach((_, i) => {
				const a = this.answers[i];
				const h = this.headers[i] ?? "";
				const val = a
					? `${a.kind === "other" ? `✎ ${a.answer}` : a.answer}${a.note ? askT(this.lang, "review.note", { note: a.note }) : ""}`
					: null;
				lines.push(
					`  ${val ? this.theme.text(askT(this.lang, "review.answered", { q: h, a: val })) : this.theme.dim(askT(this.lang, "review.answered", { q: h, a: askT(this.lang, "review.none") }))}`,
				);
			});
			const un = this.pages
				.map((_, i) => (this.answers[i] ? null : (this.headers[i] ?? "")))
				.filter((x): x is string => Boolean(x));
			if (un.length > 0) {
				lines.push(this.theme.warning(askT(this.lang, "review.unanswered", { list: un.join(askT(this.lang, "sep.list")) })));
			}
			lines.push("");
			[askT(this.lang, "submit.label"), askT(this.lang, "submit.cancel")].forEach((r, i) => {
				const active = this.submitCursor === i;
				lines.push(`${active ? this.theme.accent(POINTER) : " "} ${active ? this.theme.accentBold(r) : r}`);
			});
			lines.push(this.theme.dim(askT(this.lang, "hint.submit")));
		}
		return lines;
	}
}
