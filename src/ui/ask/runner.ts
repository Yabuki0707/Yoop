import type { PiComponent, PiTuiAltScreen, PiTuiModule } from "../../agent/pi-bridge.js";
import type {
	AskFormResult,
	AskOption,
	AskPageAnswer,
	AskQuestion,
	AskTableResult,
	AskTableRow,
	AskTreeNode,
	AskTreeResult,
	AskUiHandler,
} from "../../core/ask-schema.js";
import type { LanguageCode } from "../../core/types.js";
import { makeDockedCard } from "../docked-prompt.js";
import { createNavKeyDeduper } from "../key-dedup.js";
import type { OverlayManager } from "../overlays.js";
import { FormComponent } from "./form.js";
import { askT } from "./i18n.js";
import {
	createAskTheme,
	createPageWidget,
	escOrClear,
	hintsLine,
	type AskPage,
	type AskTheme,
	type PageWidget,
} from "./screens.js";
import { TableComponent } from "./table.js";
import { TreeComponent } from "./tree.js";

class SingleHost {
	private readonly w: PageWidget;

	constructor(
		private readonly page: AskPage,
		private readonly tuiLib: PiTuiModule,
		private readonly theme: AskTheme,
		private readonly lang: LanguageCode,
		private readonly done: (r: AskPageAnswer | null) => void,
	) {
		this.w = createPageWidget(page, tuiLib, theme, lang);
	}

	handleInput(data: string): void {
		if (this.tuiLib.matchesKey(data, "escape")) {
			if (escOrClear(this.w, this.lang) === "cancel") this.done(null);
			return;
		}
		if (this.tuiLib.matchesKey(data, "enter")) {
			const ans = this.w.confirm();
			if (!ans) {
				this.w.flash = askT(this.lang, this.page.multi ? "flash.needchoice" : "flash.needtext");
				return;
			}
			this.done(ans);
			return;
		}
		this.w.handleInput(data);
	}

	render(width: number): string[] {
		return [
			...this.w.render(width),
			"",
			...hintsLine(this.theme, this.lang, this.page.multi ? "multi" : "single", this.page.options.length),
		];
	}
}

interface WidgetHost {
	render(width: number): string[];
	handleInput(data: string): void;
}

function mountAskOverlay<T>(
	overlays: OverlayManager,
	tuiLib: PiTuiModule,
	tui: PiTuiAltScreen,
	title: string,
	build: (done: (r: T | null) => void) => WidgetHost,
): Promise<T | null> {
	return overlays.enqueueModal(
		() =>
			new Promise<T | null>((resolve) => {
				let settled = false;
				let overlayHandle: { close: () => void } | null = null;
				let removeListener: (() => void) | null = null;
				const finish = (val: T | null): void => {
					if (settled) return;
					settled = true;
					removeListener?.();
					overlayHandle?.close();
					resolve(val);
				};
				const widget = build(finish);
				const inner: PiComponent = {
					invalidate() {},
					render: (w) => widget.render(w),
				};
				const card = makeDockedCard(tuiLib, title, "", inner, "");
				overlayHandle = overlays.openDocked(card);
				tui.setFocus(null);
				tui.requestRender();
				const isDupNav = createNavKeyDeduper({
					matchesKey: (d, k) => tuiLib.matchesKey(d, k),
					keyHelpers: tuiLib.Key,
					isKeyRepeat: tuiLib.isKeyRepeat,
				});
				removeListener = tui.addInputListener((data) => {
					if (tuiLib.isKeyRelease?.(data)) return { consume: true };
					if (isDupNav(data)) return { consume: true };
					if (tuiLib.matchesKey(data, tuiLib.Key.ctrl("c"))) return { consume: true };
					widget.handleInput(data);
					tui.requestRender();
					return { consume: true };
				});
			}),
	);
}

export function createYoopAskUiHandler(
	overlays: OverlayManager,
	tuiLib: PiTuiModule,
	tui: PiTuiAltScreen,
	getLang: () => LanguageCode,
): AskUiHandler {
	const theme = createAskTheme();
	return {
		runPick: (params: { question: string; intro?: string | undefined; options: AskOption[] }) => {
			const lang = getLang();
			return mountAskOverlay<AskPageAnswer>(
				overlays,
				tuiLib,
				tui,
				askT(lang, "title.pick"),
				(done) => new SingleHost({ ...params, multi: false }, tuiLib, theme, lang, done),
			);
		},
		runPicks: (params: { question: string; intro?: string | undefined; options: AskOption[] }) => {
			const lang = getLang();
			return mountAskOverlay<AskPageAnswer>(
				overlays,
				tuiLib,
				tui,
				askT(lang, "title.picks"),
				(done) => new SingleHost({ ...params, multi: true }, tuiLib, theme, lang, done),
			);
		},
		runForm: (questions: AskQuestion[], multi: boolean) => {
			const lang = getLang();
			return mountAskOverlay<AskFormResult>(
				overlays,
				tuiLib,
				tui,
				askT(lang, multi ? "title.poll" : "title.form"),
				(done) =>
					new FormComponent(
						questions.map((q) => ({ question: q.question, intro: q.intro, options: q.options, multi })),
						questions.map((q, i) => q.header || askT(lang, "form.page", { i: i + 1 })),
						tuiLib,
						theme,
						lang,
						done,
					),
			);
		},
		runTree: (nodes: Map<string, AskTreeNode>, root: string) => {
			const lang = getLang();
			return mountAskOverlay<AskTreeResult>(
				overlays,
				tuiLib,
				tui,
				askT(lang, "title.tree"),
				(done) => new TreeComponent(nodes, root, tuiLib, theme, lang, done),
			);
		},
		runTable: (params: { title?: string | undefined; intro?: string | undefined; rows: AskTableRow[] }) => {
			const lang = getLang();
			return mountAskOverlay<AskTableResult>(
				overlays,
				tuiLib,
				tui,
				askT(lang, "title.table"),
				(done) => new TableComponent(params.title, params.intro, params.rows, tuiLib, theme, lang, done),
			);
		},
	};
}
