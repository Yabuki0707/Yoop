import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type {
	PiComponent,
	PiSelectItem,
	PiSizeValue,
	PiTerminal,
	PiTuiAltScreen,
	PiTuiModule,
} from "../agent/pi-bridge.js";
import type { TranslateFn } from "../core/i18n.js";
import { openExternalEditorSync, type ExternalEditorResult } from "./editor-launch.js";
import { c, createEditorTheme, createMarkdownTheme, overlayBg, shortPath } from "./theme.js";

export function makeOverlayCard(
	tuiLib: PiTuiModule,
	title: string,
	subtitle: string,
	inner: PiComponent,
	footerHint: string,
): PiComponent {
	const { visibleWidth, truncateToWidth } = tuiLib;
	const fillBg = (s: string): string => overlayBg(s);
	const sideL = fillBg(`${c.cardBorder("│")} `);
	const sideR = fillBg(` ${c.cardBorder("│")}`);

	return {
		invalidate() {
			inner.invalidate();
		},
		render(width: number): string[] {
			const w = Math.max(24, width);
			const innerW = Math.max(16, w - 4);
			const out: string[] = [];

			const rawTitle = `◆ ${title}`;
			const titlePart = subtitle
				? `${c.brandBold(rawTitle)}  ${c.muted(truncateToWidth(subtitle, Math.max(6, innerW - visibleWidth(rawTitle) - 4), "…"))}`
				: c.brandBold(truncateToWidth(rawTitle, Math.max(8, innerW - 2), "…"));
			const topPrefix = `╭─ ${titlePart} `;
			const topDashCount = Math.max(1, w - 1 - visibleWidth(topPrefix));
			out.push(
				fillBg(
					`${c.cardBorder("╭─")} ${titlePart} ${c.cardBorder(`${"─".repeat(topDashCount)}╮`)}`,
				),
			);

			out.push(`${sideL}${fillBg(" ".repeat(innerW))}${sideR}`);

			const bodyLines = inner.render(innerW);
			for (const rawLine of bodyLines) {
				const hasOwnBg = /\x1b\[48;/.test(rawLine);
				const lineW = visibleWidth(rawLine);
				const clipped = lineW > innerW ? truncateToWidth(rawLine, innerW, "…") : rawLine;
				const pad = Math.max(0, innerW - visibleWidth(clipped));
				const painted = hasOwnBg ? clipped : fillBg(clipped);
				out.push(`${sideL}${painted}${fillBg(" ".repeat(pad))}${sideR}`);
			}

			out.push(`${sideL}${fillBg(" ".repeat(innerW))}${sideR}`);

			if (footerHint) {
				out.push(fillBg(c.cardBorder(`├${"─".repeat(Math.max(1, w - 2))}┤`)));
				const hintText = truncateToWidth(footerHint, innerW, "…");
				const pad = Math.max(0, innerW - visibleWidth(hintText));
				out.push(`${sideL}${fillBg(`${c.subtle(hintText)}${" ".repeat(pad)}`)}${sideR}`);
			}

			out.push(fillBg(c.cardBorder(`╰${"─".repeat(Math.max(1, w - 2))}╯`)));
			return out;
		},
	};
}

export interface ModalHost {
	tuiLib: PiTuiModule;
	tui: PiTuiAltScreen;
	terminal: PiTerminal;
	t: TranslateFn;
	getExternalEditor: () => string;
	appendNotice: (msg: string, level?: "info" | "ok" | "warn" | "err") => void;
	openOverlay: (
		component: PiComponent,
		options?: { width?: PiSizeValue | undefined; minWidth?: number | undefined; maxHeight?: PiSizeValue | undefined },
	) => { close: () => void };
	selectMenu: (title: string, items: Array<PiSelectItem<string>>, opts?: { subtitle?: string }) => Promise<string | null>;
}

export async function showPreviewModal(host: ModalHost, title: string, content: string): Promise<void> {
	const { tuiLib, tui, terminal, t } = host;
	const md = new tuiLib.Markdown(content || t("empty"), 0, 0, createMarkdownTheme());
	let scrollOffset = 0;
	const termH = (): number => Math.max(12, terminal.rows ?? 24);
	const viewRows = (): number => Math.max(6, Math.floor(termH() * 0.72) - 5);

	const scrollable: PiComponent = {
		invalidate() {
			md.invalidate();
		},
		render(width: number): string[] {
			const all = md.render(Math.max(20, width));
			const maxRows = viewRows();
			const maxOff = Math.max(0, all.length - maxRows);
			if (scrollOffset > maxOff) scrollOffset = maxOff;
			if (scrollOffset < 0) scrollOffset = 0;
			const slice = all.slice(scrollOffset, scrollOffset + maxRows);
			if (all.length > maxRows) {
				slice.push(c.subtle(`── ${scrollOffset + 1}-${scrollOffset + maxRows} / ${all.length} ──`));
			}
			return slice;
		},
	};

	const panel = makeOverlayCard(tuiLib, title, "", scrollable, t("hintPreview"));
	await new Promise<void>((resolve) => {
		const overlay = host.openOverlay(panel, { width: "84%", minWidth: 50, maxHeight: "86%" });
		tui.setFocus(null);
		tui.requestRender();

		let done = false;
		const close = (): void => {
			if (done) return;
			done = true;
			removeListener();
			overlay.close();
			resolve();
		};
		const removeListener = tui.addInputListener((data) => {
			if (tuiLib.isKeyRelease?.(data)) return { consume: true };
			if (tuiLib.matchesKey(data, tuiLib.Key.ctrl("c"))) return { consume: true };
			if (
				tuiLib.matchesKey(data, tuiLib.Key.enter) ||
				tuiLib.matchesKey(data, tuiLib.Key.escape)
			) {
				close();
				return { consume: true };
			}
			if (tuiLib.matchesKey(data, tuiLib.Key.down) || data === "j") {
				scrollOffset += 1;
				tui.requestRender();
				return { consume: true };
			}
			if (tuiLib.matchesKey(data, tuiLib.Key.up) || data === "k") {
				scrollOffset = Math.max(0, scrollOffset - 1);
				tui.requestRender();
				return { consume: true };
			}
			if (tuiLib.matchesKey(data, tuiLib.Key.pageDown)) {
				scrollOffset += Math.max(4, viewRows() - 2);
				tui.requestRender();
				return { consume: true };
			}
			if (tuiLib.matchesKey(data, tuiLib.Key.pageUp)) {
				scrollOffset = Math.max(0, scrollOffset - Math.max(4, viewRows() - 2));
				tui.requestRender();
				return { consume: true };
			}
			return { consume: true };
		});
	});
}

export async function editTextInlineModal(
	host: ModalHost,
	title: string,
	subtitle: string,
	initialText: string,
): Promise<string | null> {
	const { tuiLib, tui, t } = host;
	const ed = new tuiLib.Editor(tui, createEditorTheme(), { paddingX: 1 });
	ed.setText(initialText || "");
	const panel = makeOverlayCard(tuiLib, title, subtitle, ed, t("hintEditor"));
	return await new Promise<string | null>((resolve) => {
		const overlay = host.openOverlay(panel, { width: "84%", minWidth: 50, maxHeight: "82%" });
		tui.setFocus(ed);
		tui.requestRender();

		let done = false;
		const finish = (val: string | null): void => {
			if (done) return;
			done = true;
			removeListener();
			overlay.close();
			resolve(val);
		};
		ed.onSubmit = (text) => finish(text);
		const removeListener = tui.addInputListener((data) => {
			if (tuiLib.isKeyRelease?.(data)) return { consume: true };
			if (tuiLib.matchesKey(data, tuiLib.Key.ctrl("c"))) return { consume: true };
			if (tuiLib.matchesKey(data, tuiLib.Key.ctrl("s"))) {
				finish(ed.getText());
				return { consume: true };
			}
			if (tuiLib.matchesKey(data, tuiLib.Key.escape)) {
				finish(null);
				return { consume: true };
			}
			return undefined;
		});
	});
}

export async function editPromptFileModal(
	host: ModalHost,
	title: string,
	filePath: string,
	currentText: string,
	saveFn: (next: string) => boolean | void,
): Promise<boolean> {
	const { t, terminal, tui, appendNotice, getExternalEditor } = host;
	const extEditor = getExternalEditor();
	const mode = await host.selectMenu(
		title,
		[
			{ value: "external", label: t("externalEditor"), description: extEditor },
			{ value: "inline", label: t("inlineEditor"), description: t("inlineEditorDesc") },
			{ value: "view", label: t("preview") },
		],
		{ subtitle: shortPath(filePath) },
	);

	if (!mode) return false;
	if (mode === "view") {
		await showPreviewModal(host, title, currentText);
		return false;
	}
	if (mode === "external") {
		const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-edit-"));
		const tmpFile = path.join(tmpDir, path.basename(filePath));
		let res: ExternalEditorResult;
		let updated = "";
		try {
			fs.writeFileSync(tmpFile, currentText || "", "utf8");
			res = openExternalEditorSync(tmpFile, extEditor, terminal);
			if (res.ok) updated = fs.readFileSync(tmpFile, "utf8");
		} catch (err) {
			res = { ok: false, error: err instanceof Error ? err.message : String(err) };
		} finally {
			fs.rmSync(tmpDir, { recursive: true, force: true });
		}
		tui.start();
		tui.requestRender(true);
		if (!res.ok) {
			const detail =
				res.errorCode === "signal"
					? t("editorSignal", { signal: res.signal ?? "" })
					: res.errorCode === "exit"
						? t("editorExit", { status: res.status ?? t("unknown") })
						: (res.error ?? "");
			appendNotice(`${t("error")}: ${detail}`, "err");
			return false;
		}
		if (saveFn(updated) === false) return false;
		appendNotice(`${t("saved")}: ${title}`, "ok");
		return true;
	}

	const savedText = await editTextInlineModal(host, title, shortPath(filePath), currentText);
	if (savedText === null) return false;
	if (saveFn(savedText) === false) return false;
	appendNotice(`${t("saved")}: ${title}`, "ok");
	return true;
}
