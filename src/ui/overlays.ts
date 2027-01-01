import fs from "node:fs";
import path from "node:path";
import type {
	PiComponent,
	PiContainer,
	PiEditor,
	PiSelectItem,
	PiSelectList,
	PiSizeValue,
	PiTerminal,
	PiTuiAltScreen,
	PiTuiModule,
} from "../agent/pi-bridge.js";
import type { DiffPreviewResult } from "../core/diff.js";
import { LANGUAGES } from "../core/i18n.js";
import type { TranslateFn } from "../core/i18n.js";
import { getYoopPaths } from "../core/paths.js";
import type { LanguageCode } from "../core/types.js";
import { runDockedConfirm } from "./docked-prompt.js";
import {
	editPromptFileModal,
	editTextInlineModal,
	makeOverlayCard,
	showPreviewModal,
	type ModalHost,
} from "./overlay-modals.js";
import { OptionList } from "./option-list.js";
import { c, createSelectListTheme, selectedRowBg } from "./theme.js";

export interface OverlayOpenOptions {
	width?: PiSizeValue | undefined;
	minWidth?: number | undefined;
	maxHeight?: PiSizeValue | undefined;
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
	promptDock?: PiContainer | undefined;
	isRunning: () => boolean;
	t: TranslateFn;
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
		const listTheme = createSelectListTheme();
		const listSlot = new tuiLib.Container();
		let activeList: PiSelectList = new tuiLib.SelectList(items, maxVisible, listTheme);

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
		body.addChild(listSlot);

		const panel = makeOverlayCard(
			tuiLib,
			title,
			opts.subtitle ?? "",
			body,
			opts.footerHint ?? t("hintSelect"),
		);

		return await new Promise<string | null>((resolve) => {
			let done = false;
			let removeListener: (() => void) | null = null;
			let lastFilter = "";

			const overlay = this.openOverlay(panel, {
				width: opts.width ?? "72%",
				minWidth: 46,
				maxHeight: opts.maxHeight ?? "82%",
			});

			const finish = (val: string | null): void => {
				if (done) return;
				done = true;
				removeListener?.();
				overlay.close();
				resolve(val);
			};

			const mountList = (sourceItems: Array<PiSelectItem<string>>, initialIdx = 0): void => {
				const next = new OptionList(sourceItems, maxVisible, listTheme, {
					visibleWidth: (s) => tuiLib.visibleWidth(s),
					truncateToWidth: (s, w, ell) => tuiLib.truncateToWidth(s, w, ell),
					matchesKey: (d, k) => tuiLib.matchesKey(d, k),
					isKeyRepeat: tuiLib.isKeyRepeat,
					keyHelpers: tuiLib.Key,
					selectedRowBg,
				}, t("noMatch"));
				if (sourceItems.length > 0 && initialIdx >= 0) {
					next.setSelectedIndex(Math.min(initialIdx, sourceItems.length - 1));
				}
				next.onSelect = (item) => finish(item.value);
				next.onCancel = () => finish(null);
				activeList = next;
				listSlot.clear();
				listSlot.addChild(next);
			};

			mountList(items, typeof opts.initialIndex === "number" ? opts.initialIndex : 0);
			tui.setFocus(searchInput ?? activeList);
			tui.requestRender();

			const applySearchFilter = (raw: string): void => {
				if (raw === lastFilter) return;
				lastFilter = raw;
				const q = raw.trim().toLowerCase();
				const filtered = q
					? items.filter((it) => {
							const hay = `${it.label} ${it.description ?? ""} ${it.value}`.toLowerCase();
							return hay.includes(q);
						})
					: items;
				mountList(filtered, 0);
				tui.requestRender();
			};

			if (searchInput) {
				searchInput.onSubmit = () => activeList.handleInput("\r");
				searchInput.onEscape = () => finish(null);
			}

			removeListener = tui.addInputListener((data) => {
				if (process.env.YOOP_DEBUG_KEYS === "1") {
					try {
						const logFile = path.join(getYoopPaths().home, "key-debug.log");
						fs.mkdirSync(path.dirname(logFile), { recursive: true });
						fs.appendFileSync(
							logFile,
							`${Date.now()} search=${Boolean(searchInput)} rel=${Boolean(tuiLib.isKeyRelease?.(data))} rep=${Boolean(tuiLib.isKeyRepeat?.(data))} data=${JSON.stringify(data)}\n`,
							"utf8",
						);
					} catch {
						// ignore debug write failure
					}
				}
				if (tuiLib.isKeyRelease?.(data)) return { consume: true };
				if (tuiLib.matchesKey(data, tuiLib.Key.ctrl("c"))) return { consume: true };
				if (tuiLib.matchesKey(data, tuiLib.Key.escape)) {
					finish(null);
					return { consume: true };
				}
				if (searchInput) {
					if (
						tuiLib.matchesKey(data, tuiLib.Key.up) ||
						tuiLib.matchesKey(data, tuiLib.Key.down) ||
						tuiLib.matchesKey(data, tuiLib.Key.pageUp) ||
						tuiLib.matchesKey(data, tuiLib.Key.pageDown)
					) {
						activeList.handleInput(data);
						tui.requestRender();
						return { consume: true };
					}
					if (tuiLib.matchesKey(data, tuiLib.Key.enter)) {
						activeList.handleInput("\r");
						return { consume: true };
					}
					if (opts.onKey && tuiLib.matchesKey(data, tuiLib.Key.space) && searchInput.getValue() === "") {
						const res = opts.onKey(data, activeList);
						if (res?.consume) {
							tui.requestRender();
							return { consume: true };
						}
						if (res?.finish !== undefined) {
							finish(res.finish);
							return { consume: true };
						}
					}
					setTimeout(() => {
						if (!done) applySearchFilter(searchInput.getValue());
					}, 0);
					return undefined;
				}
				if (opts.onKey) {
					const res = opts.onKey(data, activeList);
					if (res?.consume) {
						tui.requestRender();
						return { consume: true };
					}
					if (res?.finish !== undefined) {
						finish(res.finish);
						return { consume: true };
					}
				} else if (tuiLib.matchesKey(data, tuiLib.Key.space)) {
					activeList.handleInput("\r");
					return { consume: true };
				}
				return undefined;
			});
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
			let removeListener: (() => void) | null = null;
			const finish = (val: string | null): void => {
				if (done) return;
				done = true;
				removeListener?.();
				overlay.close();
				resolve(val);
			};
			input.onSubmit = (val) => finish(val.trim());
			input.onEscape = () => finish(null);
			removeListener = tui.addInputListener((data) => {
				if (tuiLib.isKeyRelease?.(data)) return { consume: true };
				if (tuiLib.matchesKey(data, tuiLib.Key.ctrl("c"))) return { consume: true };
				if (tuiLib.matchesKey(data, tuiLib.Key.escape)) {
					finish(null);
					return { consume: true };
				}
				return undefined;
			});
		});
	}

	enqueueModal<T>(fn: () => Promise<T>): Promise<T> {
		const task = this.confirmQueue.then(fn);
		this.confirmQueue = task.catch(() => {});
		return task;
	}

	openDocked(component: PiComponent): { close: () => void } {
		const dock = this.deps.promptDock;
		if (!dock) {
			return this.openOverlay(component, { width: "82%", minWidth: 50, maxHeight: "86%" });
		}
		this.activeOverlayCount++;
		dock.clear();
		dock.addChild(component);
		this.deps.tui.requestRender();
		return {
			close: () => {
				dock.clear();
				this.activeOverlayCount = Math.max(0, this.activeOverlayCount - 1);
				if (this.activeOverlayCount === 0 && this.deps.isRunning()) {
					this.deps.tui.setFocus(this.deps.mainEditor);
				}
				this.deps.tui.requestRender();
			},
		};
	}

	confirmDialog(title: string, detailText: string, diffPreview?: DiffPreviewResult | null): Promise<boolean> {
		return this.enqueueModal(() =>
			runDockedConfirm({
				tuiLib: this.deps.tuiLib,
				tui: this.deps.tui,
				openDocked: (comp) => this.openDocked(comp),
				title,
				detailText,
				diffPreview,
				allowLabel: this.deps.t("allow"),
				denyLabel: this.deps.t("deny"),
				footerHint: this.deps.t("hintConfirm"),
				t: this.deps.t,
			}),
		);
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
