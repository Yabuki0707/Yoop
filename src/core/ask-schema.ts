export const ASK_TOOL_NAMES = [
	"ask_pick",
	"ask_picks",
	"ask_form",
	"ask_poll",
	"ask_tree",
	"ask_table",
] as const;

export type AskToolName = (typeof ASK_TOOL_NAMES)[number];

export interface AskOption {
	label: string;
	description?: string | undefined;
	recommended?: boolean | undefined;
	next?: string | undefined;
}

export interface AskQuestion {
	header?: string | undefined;
	question: string;
	intro?: string | undefined;
	options: AskOption[];
}

export interface AskTreeNode {
	id: string;
	question: string;
	intro?: string | undefined;
	options: AskOption[];
}

export interface AskTableRow {
	label: string;
	description?: string | undefined;
}

export interface AskPageAnswer {
	kind: "option" | "other";
	answer: string;
	selected?: string[] | undefined;
	note?: string | undefined;
}

export interface AskFormResult {
	answers: Array<AskPageAnswer | null>;
	cancelled: boolean;
}

export interface AskTreeStep {
	nodeId: string;
	question: string;
	label: string;
	note?: string | undefined;
}

export interface AskTreeResult {
	steps: AskTreeStep[];
	ended: "completed" | "custom" | "cancelled";
	custom?: string | undefined;
	abortedAt?: string | undefined;
}

export type AskTableVerdict = "approve" | "reject" | "question" | "pending";

export interface AskTableRowResult {
	row: string;
	verdict: AskTableVerdict | null;
	note?: string | undefined;
}

export interface AskTableResult {
	rows: AskTableRowResult[];
	cancelled: boolean;
}

export interface AskToolEnvelope {
	content: Array<{ type: "text"; text: string }>;
	details: unknown;
}

export interface AskUiHandler {
	runPick(params: { question: string; intro?: string | undefined; options: AskOption[] }): Promise<AskPageAnswer | null>;
	runPicks(params: { question: string; intro?: string | undefined; options: AskOption[] }): Promise<AskPageAnswer | null>;
	runForm(questions: AskQuestion[], multi: boolean): Promise<AskFormResult | null>;
	runTree(nodes: Map<string, AskTreeNode>, root: string): Promise<AskTreeResult | null>;
	runTable(params: { title?: string | undefined; intro?: string | undefined; rows: AskTableRow[] }): Promise<AskTableResult | null>;
}

export type AskValidationResult =
	| { ok: true }
	| { ok: false; code: string; message: string };

export type AskTreeValidationResult =
	| { ok: true; nodes: AskTreeNode[]; root: string }
	| { ok: false; code: string; message: string };

const RESERVED = new Set(["other", "其他", "type something", "输入内容"]);

interface LabelIssue {
	code: string;
	label?: string | undefined;
}

function checkLabels(options: AskOption[]): LabelIssue | null {
	const seen = new Set<string>();
	for (const o of options) {
		if (!o || typeof o.label !== "string" || !o.label.trim()) return { code: "empty_label" };
		const label = o.label.trim();
		if (RESERVED.has(label.toLowerCase().replace(/\.$/, ""))) return { code: "reserved_label", label };
		if (seen.has(label)) return { code: "duplicate_option_label", label };
		seen.add(label);
	}
	if (options.filter((o) => o?.recommended).length > 1) return { code: "multiple_recommended" };
	return null;
}

export function describeLabelIssue(issue: LabelIssue, where: string): string {
	switch (issue.code) {
		case "reserved_label":
			return `${where}: option label "${issue.label ?? ""}" is reserved — the dialog appends its own custom-answer row.`;
		case "duplicate_option_label":
			return `${where}: option label "${issue.label ?? ""}" appears more than once.`;
		case "empty_label":
			return `${where}: every option needs a non-empty label.`;
		case "multiple_recommended":
			return `${where}: at most one option may set recommended:true.`;
		default:
			return `${where}: ${issue.code}`;
	}
}

export function validateQuestions(params: unknown): AskValidationResult {
	const rec = (params && typeof params === "object" ? params : {}) as Record<string, unknown>;
	if (!Array.isArray(rec.questions) && Array.isArray(rec.options)) {
		const q = rec.question;
		if (typeof q !== "string" || !q.trim()) {
			return { ok: false, code: "bad_question", message: "question must be a non-empty string" };
		}
		const err = checkLabels(rec.options as AskOption[]);
		if (err) return { ok: false, code: err.code, message: describeLabelIssue(err, `question "${q}"`) };
		return { ok: true };
	}
	if (!Array.isArray(rec.questions)) {
		return { ok: false, code: "bad_questions", message: "questions[] missing or malformed" };
	}
	const texts = new Set<string>();
	for (const rawQ of rec.questions) {
		const q = rawQ as Partial<AskQuestion>;
		if (typeof q?.question !== "string" || !q.question.trim() || !Array.isArray(q.options) || q.options.length < 2) {
			return { ok: false, code: "bad_questions", message: "questions[] missing or malformed" };
		}
		if (texts.has(q.question)) {
			return { ok: false, code: "duplicate_question", message: `duplicate question: "${q.question}"` };
		}
		texts.add(q.question);
		const err = checkLabels(q.options);
		if (err) return { ok: false, code: err.code, message: describeLabelIssue(err, `question "${q.question}"`) };
	}
	return { ok: true };
}

export function validateTree(params: unknown): AskTreeValidationResult {
	const p = (params && typeof params === "object" ? params : {}) as { root?: unknown; nodes?: unknown };
	if (typeof p.root !== "string" || !Array.isArray(p.nodes) || p.nodes.length < 1) {
		return { ok: false, code: "bad_tree", message: "root and nodes[] are required" };
	}
	const nodes = p.nodes as AskTreeNode[];
	const byId = new Map<string, AskTreeNode>();
	for (const n of nodes) {
		if (typeof n?.id !== "string" || !n.id.trim()) {
			return { ok: false, code: "bad_tree", message: "every node needs an id" };
		}
		if (byId.has(n.id)) return { ok: false, code: "duplicate_node", message: `duplicate node id: ${n.id}` };
		if (typeof n.question !== "string" || !Array.isArray(n.options) || n.options.length < 2) {
			return { ok: false, code: "bad_tree", message: `node ${n.id}: question and 2-5 options required` };
		}
		const err = checkLabels(n.options);
		if (err) return { ok: false, code: err.code, message: describeLabelIssue(err, `node ${n.id}`) };
		byId.set(n.id, n);
	}
	if (!byId.has(p.root)) {
		return { ok: false, code: "unknown_node", message: `root "${p.root}" is not in nodes` };
	}
	for (const n of nodes) {
		for (const o of n.options) {
			if (o.next !== undefined && !byId.has(o.next)) {
				return {
					ok: false,
					code: "unknown_node",
					message: `node ${n.id} option "${o.label}" points to missing node "${o.next}"`,
				};
			}
		}
	}
	const reached = new Set<string>([p.root]);
	const queue: string[] = [p.root];
	while (queue.length > 0) {
		const id = queue.shift()!;
		for (const o of byId.get(id)!.options) {
			if (o.next !== undefined && !reached.has(o.next)) {
				reached.add(o.next);
				queue.push(o.next);
			}
		}
	}
	for (const n of nodes) {
		if (!reached.has(n.id)) {
			return {
				ok: false,
				code: "orphan_node",
				message: `node "${n.id}" is unreachable: not the root and no option leads to it`,
			};
		}
	}
	const color = new Map<string, 0 | 1 | 2>();
	const visit = (id: string): boolean => {
		color.set(id, 1);
		for (const o of byId.get(id)!.options) {
			if (o.next === undefined) continue;
			const st = color.get(o.next) ?? 0;
			if (st === 1) return false;
			if (st === 0 && !visit(o.next)) return false;
		}
		color.set(id, 2);
		return true;
	};
	if (!visit(p.root)) {
		return { ok: false, code: "cycle", message: "tree contains a cycle — a branch must always be finite" };
	}
	return { ok: true, nodes, root: p.root };
}

export function validateTable(params: unknown): AskValidationResult {
	const rows = (params && typeof params === "object" ? (params as { rows?: unknown }).rows : undefined);
	if (!Array.isArray(rows) || rows.length < 2) {
		return { ok: false, code: "bad_rows", message: "rows[] (2-16) required" };
	}
	const seen = new Set<string>();
	for (const r of rows as Array<{ label?: unknown }>) {
		if (typeof r?.label !== "string" || !r.label.trim()) {
			return { ok: false, code: "bad_rows", message: "every row needs a label" };
		}
		if (seen.has(r.label)) {
			return { ok: false, code: "duplicate_row", message: `duplicate row label: ${r.label}` };
		}
		seen.add(r.label);
	}
	return { ok: true };
}

const DECLINE = "User declined to answer.";
const VERDICT_TEXT: Record<AskTableVerdict, string> = {
	approve: "approved ✓",
	reject: "rejected ✗",
	question: "questioned ?",
	pending: "pending(待商榷) …",
};

function envelope(text: string, details: unknown): AskToolEnvelope {
	return { content: [{ type: "text", text }], details };
}

export function askErrorEnvelope(message: string, code: string): AskToolEnvelope {
	return envelope(
		`Error [${code}]: ${message.trim().replace(/[.。]$/, "")}. The questionnaire was NOT shown — fix the arguments and call again. Do NOT treat this as a decline.`,
		{ cancelled: true, error: code },
	);
}

export function askNoUiEnvelope(): AskToolEnvelope {
	return envelope(
		"Error: no UI available in this run — ask in plain text instead. Do NOT treat this as a decline.",
		{ cancelled: true, error: "no_ui" },
	);
}

function answerText(q: string, a: AskPageAnswer): string {
	if (a.kind === "other") return `"${q}" → custom answer: "${a.answer}" (no option adopted)`;
	return `"${q}" → "${a.answer}"${a.note ? ` (note: "${a.note}")` : ""}`;
}

export function pickEnvelope(q: string, a: AskPageAnswer | null, recommended?: string): AskToolEnvelope {
	if (!a) return envelope(DECLINE, { cancelled: true });
	if (a.kind === "other") {
		return envelope(`User answered "${q}" with a custom answer: "${a.answer}" (no option adopted).`, {
			question: q,
			kind: "other",
			answer: a.answer,
		});
	}
	const rec = a.answer === recommended ? " (the recommended option)" : "";
	const note = a.note ? ` Note: "${a.note}".` : "";
	return envelope(`User chose "${a.answer}" for "${q}"${rec}.${note}`, {
		question: q,
		kind: "option",
		answer: a.answer,
		note: a.note,
	});
}

export function picksEnvelope(q: string, a: AskPageAnswer | null): AskToolEnvelope {
	if (!a) return envelope(DECLINE, { cancelled: true });
	if (a.kind === "other") {
		return envelope(`User answered "${q}" with a custom answer: "${a.answer}" (no option adopted).`, {
			question: q,
			kind: "other",
			answer: a.answer,
		});
	}
	const sel = a.selected ?? [];
	const note = a.note ? ` Note: "${a.note}".` : "";
	return envelope(`User selected for "${q}": ${sel.map((s) => `"${s}"`).join(", ")}.${note}`, {
		question: q,
		kind: "option",
		selected: sel,
		note: a.note,
	});
}

export function formEnvelope(questions: string[], answers: Array<AskPageAnswer | null>): AskToolEnvelope {
	const mapped = questions.map((q, i) => {
		const a = answers[i];
		return a ? { question: q, ...a } : { question: q };
	});
	if (answers.every((a) => !a)) {
		return envelope("User submitted the questionnaire leaving every question blank.", {
			submitted: true,
			answers: mapped,
			unanswered: questions.slice(),
		});
	}
	const lines: string[] = [];
	const unanswered: string[] = [];
	questions.forEach((q, i) => {
		const a = answers[i];
		if (a) lines.push(answerText(q, a));
		else unanswered.push(q);
	});
	let text = `User answered the questionnaire:\n${lines.join("\n")}`;
	if (unanswered.length > 0) text += `\nUnanswered (left blank): ${unanswered.map((q) => `"${q}"`).join(", ")}.`;
	return envelope(text, { answers: mapped, unanswered });
}

export function treeEnvelope(r: AskTreeResult | null): AskToolEnvelope {
	if (!r) return envelope("User declined; the branch was abandoned.", { cancelled: true });
	const steps = r.steps.map((s) => `"${s.question}"="${s.label}"${s.note ? ` (note: "${s.note}")` : ""}`);
	if (r.ended === "completed") {
		return envelope(`Branch completed (${r.steps.length} question(s)): ${steps.join("; ")}.`, {
			path: r.steps,
			ended: r.ended,
		});
	}
	if (r.ended === "custom") {
		return envelope(
			`Branch ended at "${r.abortedAt ?? ""}" by a custom answer: "${r.custom ?? ""}" — the rest of the tree was NOT asked. ` +
				(steps.length ? `Earlier answers: ${steps.join("; ")}.` : "No question was answered by option."),
			{ path: r.steps, ended: r.ended, custom: r.custom, abortedAt: r.abortedAt },
		);
	}
	return envelope(`User declined; the branch was abandoned after ${r.steps.length} question(s).`, {
		path: r.steps,
		ended: "cancelled",
	});
}

export function tableEnvelope(r: AskTableResult | null): AskToolEnvelope {
	if (!r) return envelope("User declined to review the table.", { cancelled: true });
	const lines = r.rows.map(
		(x) => `"${x.row}": ${x.verdict ? VERDICT_TEXT[x.verdict] : "(unmarked)"}${x.note ? ` — note: "${x.note}"` : ""}`,
	);
	const unmarked = r.rows.filter((x) => !x.verdict).length;
	let text = `User reviewed the table:\n${lines.join("\n")}`;
	if (unmarked > 0) text += `\n${unmarked} row(s) left unmarked.`;
	return envelope(text, { rows: r.rows });
}
