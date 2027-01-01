import type {
	PiComponent,
	PiSelectItem,
	PiTuiAltScreen,
	PiTuiModule,
} from "../agent/pi-bridge.js";
import type { DiffPreviewResult } from "../core/diff.js";
import type { TranslateFn } from "../core/i18n.js";
import { OptionList } from "./option-list.js";
import { c, createSelectListTheme, overlayBg, selectedRowBg } from "./theme.js";

/**
 * Renders a full-width card anchored directly above the bottom editor input,
 * visually integrated with the input dock instead of floating in the middle of the screen.
 */
export function makeDockedCard(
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

			const bodyLines = inner.render(innerW);
			for (const rawLine of bodyLines) {
				const hasOwnBg = /\x1b\[48;/.test(rawLine);
				const lineW = visibleWidth(rawLine);
				const clipped = lineW > innerW ? truncateToWidth(rawLine, innerW, "…") : rawLine;
				const pad = Math.max(0, innerW - visibleWidth(clipped));
				const painted = hasOwnBg ? clipped : fillBg(clipped);
				out.push(`${sideL}${painted}${fillBg(" ".repeat(pad))}${sideR}`);
			}

			if (footerHint) {
				const hintText = truncateToWidth(footerHint, innerW, "…");
				const pad = Math.max(0, innerW - visibleWidth(hintText));
				out.push(`${sideL}${fillBg(`${c.subtle(hintText)}${" ".repeat(pad)}`)}${sideR}`);
			}

			out.push(fillBg(c.cardBorder(`╰${"─".repeat(Math.max(1, w - 2))}╯`)));
			return out;
		},
	};
}

export interface DockedConfirmParams {
	tuiLib: PiTuiModule;
	tui: PiTuiAltScreen;
	openDocked: (component: PiComponent) => { close: () => void };
	title: string;
	detailText: string;
	diffPreview?: DiffPreviewResult | null | undefined;
	allowLabel: string;
	denyLabel: string;
	footerHint: string;
	t: TranslateFn;
}

function renderDiffLines(diff: DiffPreviewResult, t: TranslateFn): string {
	const header = c.subtle(t("diffPreviewHeader", { added: diff.added, removed: diff.removed }));
	const body = diff.lines.map((line) => {
		if (line.kind === "add") return c.ok(line.text);
		if (line.kind === "del") return c.err(line.text);
		if (line.kind === "meta") return c.subtle(line.text);
		return c.muted(line.text);
	});
	return [header, ...body].join("\n");
}

export function runDockedConfirm(params: DockedConfirmParams): Promise<boolean> {
	const { tuiLib, tui } = params;
	const items: Array<PiSelectItem<string>> = [
		{ value: "yes", label: params.allowLabel },
		{ value: "no", label: params.denyLabel },
	];
	const list = new OptionList(items, 2, createSelectListTheme(), {
		visibleWidth: (s) => tuiLib.visibleWidth(s),
		truncateToWidth: (s, w, ell) => tuiLib.truncateToWidth(s, w, ell),
		matchesKey: (d, k) => tuiLib.matchesKey(d, k),
		isKeyRepeat: tuiLib.isKeyRepeat,
		keyHelpers: tuiLib.Key,
		selectedRowBg,
	}, params.t("noMatch"));

	const body = new tuiLib.Container();
	const detail = params.detailText.trim();
	if (detail) {
		body.addChild(new tuiLib.Text(c.text(detail), 0, 0));
	}
	if (params.diffPreview && params.diffPreview.lines.length > 0) {
		body.addChild(new tuiLib.Text(renderDiffLines(params.diffPreview, params.t), 0, 0));
	}
	if (detail || (params.diffPreview && params.diffPreview.lines.length > 0)) {
		body.addChild(new tuiLib.Spacer(1));
	}
	body.addChild(list);

	const card = makeDockedCard(tuiLib, params.title, "", body, params.footerHint);

	return new Promise<boolean>((resolve) => {
		let done = false;
		let removeListener: (() => void) | null = null;
		const handle = params.openDocked(card);

		const finish = (allowed: boolean): void => {
			if (done) return;
			done = true;
			removeListener?.();
			handle.close();
			resolve(allowed);
		};

		list.onSelect = (item) => finish(item.value === "yes");
		list.onCancel = () => finish(false);
		tui.setFocus(list);
		tui.requestRender();

		removeListener = tui.addInputListener((data) => {
			if (tuiLib.isKeyRelease?.(data)) return { consume: true };
			if (tuiLib.matchesKey(data, tuiLib.Key.ctrl("c"))) return { consume: true };
			if (tuiLib.matchesKey(data, tuiLib.Key.escape)) {
				finish(false);
				return { consume: true };
			}
			if (tuiLib.matchesKey(data, tuiLib.Key.space)) {
				list.handleInput("\r");
				return { consume: true };
			}
			return undefined;
		});
	});
}
