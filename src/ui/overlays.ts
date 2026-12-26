import type {
	PiComponent,
	PiEditor,
	PiSelectItem,
	PiSelectList,
	PiTerminal,
	PiTuiAltScreen,
	PiTuiModule,
} from "../agent/pi-bridge.js";
import { LANGUAGES } from "../core/i18n.js";
import type { LanguageCode } from "../core/types.js";
import {
	editPromptFileModal,
	editTextInlineModal,
	makeOverlayCard,
	showPreviewModal,
	type ModalHost,
} from "./overlay-modals.js";
import { c, createSelectListTheme } from "./theme.js";

export interface OverlayOpenOptions {
	width?: string | number | undefined;
	minWidth?: number | undefined;
	maxHeight?: string | number | undefined;
}

export interface SelectMenuOptions extends OverlayOpenOptions {
	subtitle?: string | undefined;
	headerNode?: PiComponent | undefined;
	searchable?: boolean | undefined;
	initialIndex?: number | undefined;
	maxVisible?: number | undefined;
	footerHint?: string | undefined;
	onKey?: (data: string, selectList: PiSelectList) => { consume?: boolean; finish?: string | null } | undefined;
}

export interface OverlayManagerDeps {
	tuiLib: PiTuiModule;
	tui: PiTuiAltScreen;
	terminal: PiTerminal;
	mainEditor: PiEditor;
	isRunning: () => boolean;
	t: (key: string) => string;
	getExternalEditor: () => string;
	appendNotice: (msg: string, level?: "info" | "ok" | "warn" | "err") => void;
}

export class OverlayManager {
	private activeOverlayCount = 0;
	private confirmQueue: Promise<unknown> = Promise.resolve();

	constructor(private readonly deps: OverlayManagerDeps) {}

	private get modalHost(): ModalHost {
		return {
			tuiLib: this.deps.tuiLib,
			tui: this.deps.tui,
			terminal: this.deps.terminal,
			t: this.deps.t,
			getExternalEditor: this.deps.getExternalEditor,
			appendNotice: this.deps.appendNotice,
			openOverlay: (cNode, opts) => this.openOverlay(cNode, opts),
			selectMenu: (title, items, opts) => this.selectMenu(title, items, opts),
		};
	}

	hasActiveOverlay(): boolean {
		return this.activeOverlayCount > 0;
	}

	openOverlay(component: PiComponent, options: OverlayOpenOptions = {}): { close: () => void } {
		this.activeOverlayCount++;
		const handle = this.deps.tui.showOverlay(component, {
			anchor: "center",
			width: options.width ?? "74%",
			minWidth: options.minWidth ?? 46,
			maxHeight: options.maxHeight ?? "80%",
			margin: 1,
		});
		return {
			close: () => {
				handle.hide();
				this.activeOverlayCount = Math.max(0, this.activeOverlayCount - 1);
				if (this.activeOverlayCount === 0 && this.deps.isRunning()) {
					this.deps.tui.setFocus(this.deps.mainEditor);
				}
				this.deps.tui.requestRender();
			},
		};
	}

	async selectMenu(
		title: string,
		items: Array<PiSelectItem<string>>,
		opts: SelectMenuOptions = {},
	): Promise<string | null> {
		if (items.length === 0) return null;
		const { tuiLib, tui, t } = this.deps;
		const maxVisible = Math.min(opts.maxVisible ?? 10, Math.max(4, items.length));
		const selectList = new tuiLib.SelectList(items, maxVisible, createSelectListTheme());
		if (typeof opts.initialIndex === "number" && opts.initialIndex >= 0) {
			selectList.setSelectedIndex(Math.min(opts.initialIndex, items.length - 1));
		}

		const body = new tuiLib.Container();
		if (opts.headerNode) {
			body.addChild(opts.headerNode);
			body.addChild(new tuiLib.Spacer(1));
		}
		const searchInput = opts.searchable ? new tuiLib.Input() : null;
		if (searchInput) {
			body.addChild(new tuiLib.Text(c.muted(t("filter")), 0, 0));
			body.addChild(searchInput);
			body.addChild(new tuiLib.Spacer(1));
		}
		body.addChild(selectList);

		const panel = makeOverlayCard(
			tuiLib,
			title,
			opts.subtitle ?? "",
			body,
			opts.footerHint ?? t("hintSelect"),
		);

		return await new Promise<string | null>((resolve) => {
			const overlay = this.openOverlay(panel, {
				width: opts.width ?? "72%",
				minWidth: 46,
				maxHeight: opts.maxHeight ?? "82%",
			});
			tui.setFocus(searchInput ?? selectList);
			tui.requestRender();

			let done = false;
			let removeListener: (() => void) | null = null;
			const finish = (val: string | null): void => {
				if (done) return;
				done = true;
				removeListener?.();
				overlay.close();
				resolve(val);
			};

			selectList.onSelect = (item) => finish(item.value);
			selectList.onCancel = () => finish(null);

			if (searchInput) {
				searchInput.onSubmit = () => selectList.handleInput("\r");
				searchInput.onEscape = () => finish(null);
				removeListener = tui.addInputListener((data) => {
					if (tuiLib.matchesKey(data, tuiLib.Key.up) || tuiLib.matchesKey(data, tuiLib.Key.down)) {
						selectList.handleInput(data);
						tui.requestRender();
						return { consume: true };
					}
					if (tuiLib.matchesKey(data, tuiLib.Key.ctrl("c"))) {
						finish(null);
						return { consume: true };
					}
					setTimeout(() => {
						if (!done) {
							selectList.setFilter(searchInput.getValue());
							tui.requestRender();
						}
					}, 0);
					return undefined;
				});
			} else {
				removeListener = tui.addInputListener((data) => {
					if (tuiLib.matchesKey(data, tuiLib.Key.ctrl("c"))) {
						finish(null);
						return { consume: true };
					}
					if (opts.onKey) {
						const res = opts.onKey(data, selectList);
						if (res?.consume) {
							tui.requestRender();
							return { consume: true };
						}
						if (res?.finish !== undefined) {
							finish(res.finish);
							return { consume: true };
						}
					}
					return undefined;
				});
			}
		});
	}

	async promptTextInput(
		title: string,
		opts: { subtitle?: string; initialValue?: string; hint?: string } = {},
	): Promise<string | null> {
		const { tuiLib, tui } = this.deps;
		const input = new tuiLib.Input();
		if (opts.initialValue) input.setValue(opts.initialValue);
		const panel = makeOverlayCard(tuiLib, title, opts.subtitle ?? "", input, opts.hint ?? "Enter · Esc");

		return await new Promise<string | null>((resolve) => {
			const overlay = this.openOverlay(panel, { width: "68%", minWidth: 44, maxHeight: "40%" });
			tui.setFocus(input);
			tui.requestRender();

			let done = false;
			const finish = (val: string | null): void => {
				if (done) return;
				done = true;
				removeListener();
				overlay.close();
				resolve(val);
			};
			const removeListener = tui.addInputListener((data) => {
				if (tuiLib.matchesKey(data, tuiLib.Key.ctrl("c"))) {
					finish(null);
					return { consume: true };
				}
				return undefined;
			});
			input.onSubmit = (val) => finish(val.trim());
			input.onEscape = () => finish(null);
		});
	}

	enqueueModal<T>(fn: () => Promise<T>): Promise<T> {
		const task = this.confirmQueue.then(fn);
		this.confirmQueue = task.catch(() => {});
		return task;
	}

	confirmDialog(title: string, detailText: string): Promise<boolean> {
		return this.enqueueModal(async () => {
			const res = await this.selectMenu(
				title,
				[
					{ value: "yes", label: this.deps.t("allow") },
					{ value: "no", label: this.deps.t("deny") },
				],
				{
					subtitle: detailText,
					footerHint: this.deps.t("hintConfirm"),
					width: "58%",
				},
			);
			return res === "yes";
		});
	}

	showPreview(title: string, content: string): Promise<void> {
		return showPreviewModal(this.modalHost, title, content);
	}

	editTextInlineModal(title: string, subtitle: string, initialText: string): Promise<string | null> {
		return editTextInlineModal(this.modalHost, title, subtitle, initialText);
	}

	editPromptFileInteractive(
		title: string,
		filePath: string,
		currentText: string,
		saveFn: (next: string) => boolean | void,
	): Promise<boolean> {
		return editPromptFileModal(this.modalHost, title, filePath, currentText, saveFn);
	}

	async pickLanguage(title: string, currentCode: string): Promise<LanguageCode | null> {
		const curIdx = Math.max(0, LANGUAGES.findIndex((l) => l.code === currentCode));
		const items = LANGUAGES.map((l) => ({
			value: l.code,
			label: `${l.code === currentCode ? "● " : "  "}${l.nativeName}`,
			description: l.code,
		}));
		const picked = await this.selectMenu(title, items, {
			initialIndex: curIdx,
			maxVisible: 12,
			width: "60%",
		});
		return picked as LanguageCode | null;
	}
}
