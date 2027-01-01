import path from "node:path";
import type {
	PiBox,
	PiComponent,
	PiContainer,
	PiToolResult,
	PiTuiAltScreen,
	PiTuiModule,
} from "../agent/pi-bridge.js";
import { FILE_FINGERPRINT_PREFIX, FILE_FINGERPRINT_UPDATED_PREFIX } from "../core/fingerprint.js";
import type { TranslateFn } from "../core/i18n.js";
import { c, shortPath, toolErrorBg, toolPendingBg, toolSuccessBg } from "./theme.js";

interface ToolCard {
	id: string;
	toolName: string;
	args: Record<string, unknown> | undefined;
	status: "pending" | "done";
	isError: boolean;
	result: PiToolResult | string | undefined;
	expanded: boolean | undefined;
	box: PiBox;
}

export class ToolCardController {
	private readonly cards = new Map<string, ToolCard>();
	private expandedAll = false;

	constructor(
		private readonly tuiLib: PiTuiModule,
		private readonly tui: PiTuiAltScreen,
		private readonly transcript: PiContainer,
		private readonly getProjectRoot: () => string | null,
		private readonly t: TranslateFn,
	) {}

	private formatDisplayPath(rawPath: unknown): string {
		if (!rawPath) return "";
		const s = String(rawPath);
		const root = this.getProjectRoot();
		if (root) {
			const abs = path.isAbsolute(s) ? path.resolve(s) : path.resolve(root, s);
			const rel = path.relative(path.resolve(root), abs);
			if (rel === "") return ".";
			if (!rel.startsWith("..") && !path.isAbsolute(rel)) {
				return rel.replace(/\\/g, "/");
			}
		}
		return shortPath(s);
	}

	private formatHeader(toolName: string, args: Record<string, unknown> | undefined): string {
		const lower = toolName.toLowerCase();
		if (lower === "read" || lower === "write" || lower === "edit") {
			const p = this.formatDisplayPath(args?.path);
			let suffix = "";
			if (lower === "read" && (args?.offset || args?.limit)) {
				const start = Number(args.offset ?? 1);
				const limit = args.limit ? Number(args.limit) : 0;
				const end = limit ? start + limit - 1 : "";
				suffix = c.subtle(`:${start}${end ? `-${end}` : ""}`);
			}
			return `${c.toolTitle(toolName)} ${c.toolArg(p)}${suffix}`;
		}
		if (lower === "ls") {
			return `${c.toolTitle("ls")} ${c.toolArg(this.formatDisplayPath(args?.path ?? "."))}`;
		}
		if (lower === "find") {
			const pat = args?.pattern ? String(args.pattern) : "*";
			const p = args?.path ? ` in ${this.formatDisplayPath(args.path)}` : "";
			return `${c.toolTitle("find")} ${c.toolArg(pat)}${c.subtle(p)}`;
		}
		if (lower === "grep") {
			const pat = args?.pattern ? `/${String(args.pattern)}/` : "";
			const p = args?.path ? ` in ${this.formatDisplayPath(args.path)}` : "";
			return `${c.toolTitle("grep")} ${c.toolArg(pat)}${c.subtle(p)}`;
		}
		if (lower === "bash" || lower === "powershell") {
			const cmd = String(args?.command ?? "").replace(/\s+/g, " ").slice(0, 72);
			return `${c.toolTitle("$")} ${c.toolArg(cmd)}`;
		}
		if (lower === "subagent") {
			return `${c.toolTitle("subagent")} ${c.accent(String(args?.role ?? ""))}`;
		}
		if (lower === "ask_pick" || lower === "ask_picks") {
			return `${c.toolTitle(lower)} ${c.toolArg(String(args?.question ?? "").slice(0, 64))}`;
		}
		if (lower === "ask_form" || lower === "ask_poll") {
			const count = Array.isArray(args?.questions) ? args.questions.length : 0;
			return `${c.toolTitle(lower)} ${c.toolArg(this.t("askQuestionsCount", { count }))}`;
		}
		if (lower === "ask_tree") {
			const count = Array.isArray(args?.nodes) ? args.nodes.length : 0;
			return `${c.toolTitle("ask_tree")} ${c.toolArg(this.t("askTreeLabel", { count }))}`;
		}
		if (lower === "ask_table") {
			const count = Array.isArray(args?.rows) ? args.rows.length : 0;
			const label = args?.title ? String(args.title).slice(0, 48) : this.t("askTableRowsCount", { count });
			return `${c.toolTitle("ask_table")} ${c.toolArg(label)}`;
		}
		return c.toolTitle(toolName);
	}

	private extractOutputText(result: PiToolResult | string | undefined): string {
		if (!result) return "";
		if (typeof result === "string") return result;
		if (Array.isArray(result.content)) {
			return result.content
				.filter((part) => part.type === "text" && typeof part.text === "string")
				.map((part) => part.text ?? "")
				.join("\n")
				.trim();
		}
		return "";
	}

	private buildBody(card: ToolCard): PiComponent {
		const header = this.formatHeader(card.toolName, card.args);
		if (card.status === "pending") {
			return new this.tuiLib.Text(header, 0, 0);
		}

		const rawOutput = this.extractOutputText(card.result);
		const lines = rawOutput ? rawOutput.split(/\r?\n/) : [];
		const lower = card.toolName.toLowerCase();
		const expanded = card.expanded ?? this.expandedAll;

		let previewLines: string[] = [];
		let remaining = 0;

		if (card.isError) {
			const maxErr = expanded ? lines.length : 4;
			previewLines = lines.slice(0, maxErr).map((l) => c.toolError(l));
			remaining = Math.max(0, lines.length - maxErr);
		} else if (expanded) {
			previewLines = lines.map((l) => c.toolOutput(l));
		} else if (lower === "ls" || lower === "find" || lower === "grep") {
			const maxPreview = 6;
			previewLines = lines.slice(0, maxPreview).map((l) => c.toolOutput(l));
			remaining = Math.max(0, lines.length - maxPreview);
		} else if (lower === "read") {
			const fpLine = [...lines].reverse().find((l) => l.startsWith(FILE_FINGERPRINT_PREFIX));
			if (fpLine) previewLines = [c.subtle(fpLine)];
			else if (lines.length > 0) previewLines = [c.subtle(this.t("toolLinesCount", { count: lines.length }))];
		} else if (lower === "write" || lower === "edit") {
			const fpLine = [...lines]
				.reverse()
				.find((l) => l.startsWith(FILE_FINGERPRINT_PREFIX) || l.startsWith(FILE_FINGERPRINT_UPDATED_PREFIX));
			if (fpLine) previewLines = [c.subtle(fpLine)];
		} else if (lines.length > 0) {
			const maxPreview = 4;
			previewLines = lines.slice(0, maxPreview).map((l) => c.toolOutput(l));
			remaining = Math.max(0, lines.length - maxPreview);
		}

		const out = [header, ...previewLines];
		if (remaining > 0) {
			out.push(c.subtle(`… (${remaining} more lines, Ctrl+O or click)`));
		}
		return new this.tuiLib.Text(out.join("\n"), 0, 0);
	}

	private updateCard(card: ToolCard): void {
		const bg = card.status === "pending" ? toolPendingBg : card.isError ? toolErrorBg : toolSuccessBg;
		card.box.setBgFn(bg);
		card.box.clear();
		card.box.addChild(this.buildBody(card));
		card.box.invalidate();
		this.tui.requestRender();
	}

	startTool(toolCallId: string | undefined, toolName: string, args: Record<string, unknown> | undefined): void {
		const id = toolCallId ?? `tool-${Date.now()}-${Math.random()}`;
		const box = new this.tuiLib.Box(1, 0, toolPendingBg);
		const card: ToolCard = {
			id,
			toolName,
			args,
			status: "pending",
			isError: false,
			result: undefined,
			expanded: undefined,
			box,
		};
		this.cards.set(id, card);
		this.updateCard(card);
		this.transcript.addChild(new this.tuiLib.Spacer(1));
		const region = new this.tuiLib.MouseRegion(box, (ev) => {
			if (card.status === "pending" || ev.type !== "click" || ev.button !== "left") return undefined;
			card.expanded = !(card.expanded ?? this.expandedAll);
			this.updateCard(card);
			return { handled: true };
		});
		this.transcript.addChild(region);
		this.tui.requestRender();
	}

	finishTool(
		toolCallId: string | undefined,
		isError: boolean,
		result: PiToolResult | string | undefined,
	): void {
		if (!toolCallId) return;
		const card = this.cards.get(toolCallId);
		if (!card) return;
		card.status = "done";
		card.isError = isError;
		card.result = result;
		this.updateCard(card);
	}

	toggleExpandedAll(): void {
		this.expandedAll = !this.expandedAll;
		for (const card of this.cards.values()) {
			card.expanded = undefined;
			this.updateCard(card);
		}
	}

	clear(): void {
		this.cards.clear();
	}
}
