import type { PiTuiModule } from "../../agent/pi-bridge.js";
import type { AskPageAnswer, AskTreeNode, AskTreeResult, AskTreeStep } from "../../core/ask-schema.js";
import type { LanguageCode } from "../../core/types.js";
import { askT } from "./i18n.js";
import { createPageWidget, escOrClear, hintsLine, type AskTheme, type PageWidget } from "./screens.js";

export class TreeComponent {
	private readonly widgets = new Map<string, PageWidget>();
	private readonly stack: Array<{ nodeId: string; answer: AskPageAnswer }> = [];
	private currentId: string;
	private notice = "";
	private readonly depthCache = new Map<string, number>();

	constructor(
		private readonly nodes: Map<string, AskTreeNode>,
		root: string,
		private readonly tuiLib: PiTuiModule,
		private readonly theme: AskTheme,
		private readonly lang: LanguageCode,
		private readonly done: (r: AskTreeResult | null) => void,
	) {
		this.currentId = root;
	}

	private depth(id: string): number {
		const hit = this.depthCache.get(id);
		if (hit !== undefined) return hit;
		const node = this.nodes.get(id);
		if (!node) return 0;
		let d = 1;
		for (const o of node.options) {
			if (o.next !== undefined) d = Math.max(d, 1 + this.depth(o.next));
		}
		this.depthCache.set(id, d);
		return d;
	}

	private leadsFor(o: { next?: string | undefined }): string {
		if (o.next === undefined) return askT(this.lang, "leads.end");
		const nextNode = this.nodes.get(o.next);
		if (!nextNode) return askT(this.lang, "leads.end");
		const q = this.tuiLib.truncateToWidth(nextNode.question, 24, "…");
		return askT(this.lang, "leads.next", { q, n: this.depth(o.next) });
	}

	private widget(): PageWidget {
		let w = this.widgets.get(this.currentId);
		if (!w) {
			const n = this.nodes.get(this.currentId)!;
			w = createPageWidget(
				{
					question: n.question,
					intro: n.intro,
					multi: false,
					options: n.options.map((o) => ({ ...o, leads: this.leadsFor(o) })),
				},
				this.tuiLib,
				this.theme,
				this.lang,
			);
			this.widgets.set(this.currentId, w);
		}
		return w;
	}

	private toSteps(): AskTreeStep[] {
		return this.stack.map((s) => ({
			nodeId: s.nodeId,
			question: this.nodes.get(s.nodeId)!.question,
			label: s.answer.answer,
			...(s.answer.note ? { note: s.answer.note } : {}),
		}));
	}

	private confirm(): void {
		const w = this.widget();
		const ans = w.confirm();
		if (!ans) {
			w.flash = askT(this.lang, "flash.needtext");
			return;
		}
		this.notice = "";
		const node = this.nodes.get(this.currentId)!;
		if (ans.kind === "other") {
			this.done({
				steps: this.toSteps(),
				ended: "custom",
				custom: ans.answer,
				abortedAt: node.question,
			});
			return;
		}
		const opt = node.options.find((o) => o.label === ans.answer);
		this.stack.push({ nodeId: this.currentId, answer: ans });
		if (!opt || opt.next === undefined) {
			this.done({ steps: this.toSteps(), ended: "completed" });
		} else {
			this.currentId = opt.next;
		}
	}

	handleInput(data: string): void {
		if (this.tuiLib.matchesKey(data, "escape")) {
			if (escOrClear(this.widget(), this.lang) === "cleared") return;
			this.done({ steps: this.toSteps(), ended: "cancelled" });
			return;
		}
		if (this.tuiLib.matchesKey(data, "enter")) {
			this.confirm();
			return;
		}
		if (this.tuiLib.matchesKey(data, "left") || this.tuiLib.matchesKey(data, "alt+left")) {
			const w = this.widget();
			if (this.tuiLib.matchesKey(data, "left") && w.text.length > 0) {
				w.handleInput(data);
				return;
			}
			const popped = this.stack.pop();
			if (popped) {
				this.currentId = popped.nodeId;
				this.widget().reset();
				this.notice = askT(this.lang, "notice.void.one");
			}
			return;
		}
		this.widget().handleInput(data);
	}

	render(width: number): string[] {
		const w = this.widget();
		const lines: string[] = [];
		lines.push(this.theme.dim(askT(this.lang, "tree.progress", { i: this.stack.length + 1 })));
		lines.push("");
		if (this.notice) {
			lines.push(this.theme.warning(this.notice));
			lines.push("");
		}
		lines.push(...w.render(width));
		lines.push("");
		lines.push(...hintsLine(this.theme, this.lang, "tree", w.page.options.length));
		return lines;
	}
}
