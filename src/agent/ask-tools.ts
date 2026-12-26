import {
	askErrorEnvelope,
	askNoUiEnvelope,
	formEnvelope,
	pickEnvelope,
	picksEnvelope,
	tableEnvelope,
	treeEnvelope,
	validateQuestions,
	validateTable,
	validateTree,
	type AskOption,
	type AskQuestion,
	type AskTableRow,
	type AskTreeNode,
	type AskUiHandler,
} from "../core/ask-schema.js";
import { loadTypeBox, type PiCustomTool } from "./pi-bridge.js";

const FOLLOW_UP_RULES = [
	"Ask when a requirement is ambiguous and a wrong guess would cost real work.",
	"Never author an option labeled 其他 / Other / Type something — the dialog appends its own custom-answer row and reserved labels are rejected at runtime.",
	"If your options clearly miss what the user wants (they keep typing custom answers), do NOT send another questionnaire — stop and realign in plain conversation.",
	"Do not stack several ask_* calls back-to-back — group independent questions into ask_form / ask_poll, and use ask_tree when later questions depend on earlier answers.",
];

export async function createAskSuiteToolDefinitions(
	askUiHandler: AskUiHandler | null,
): Promise<Array<PiCustomTool<Record<string, unknown>>>> {
	const { Type } = await loadTypeBox();

	const OptionSchema = Type.Object({
		label: Type.String({ maxLength: 60, description: "1-5 words" }),
		description: Type.Optional(Type.String({ maxLength: 200 })),
		recommended: Type.Optional(Type.Boolean({ description: "at most one option per question" })),
	});
	const FormQSchema = Type.Object({
		header: Type.Optional(Type.String({ maxLength: 16 })),
		question: Type.String({ maxLength: 200 }),
		intro: Type.Optional(Type.String({ maxLength: 300 })),
		options: Type.Array(OptionSchema, { minItems: 2, maxItems: 5 }),
	});
	const PollQSchema = Type.Object({
		header: Type.Optional(Type.String({ maxLength: 16 })),
		question: Type.String({ maxLength: 200 }),
		intro: Type.Optional(Type.String({ maxLength: 300 })),
		options: Type.Array(OptionSchema, { minItems: 2, maxItems: 8 }),
	});
	const TreeOptSchema = Type.Object({
		label: Type.String({ maxLength: 60 }),
		description: Type.Optional(Type.String({ maxLength: 200 })),
		recommended: Type.Optional(Type.Boolean()),
		next: Type.Optional(Type.String({ description: "id of next node; omit to end branch" })),
	});
	const TreeNodeSchema = Type.Object({
		id: Type.String({ maxLength: 40 }),
		question: Type.String({ maxLength: 200 }),
		intro: Type.Optional(Type.String({ maxLength: 300 })),
		options: Type.Array(TreeOptSchema, { minItems: 2, maxItems: 5 }),
	});
	const TableRowSchema = Type.Object({
		label: Type.String({ maxLength: 80 }),
		description: Type.Optional(Type.String({ maxLength: 200 })),
	});

	return [
		{
			name: "ask_pick",
			label: "单题单选",
			description: "单题单选 — ONE single-choice question (2-5 options) in Yoop overlay. Dialog appends its own Note/Other input row; never author 其他/Other.",
			promptSnippet: "Ask the user one single-choice question (2-5 options)",
			promptGuidelines: FOLLOW_UP_RULES,
			parameters: Type.Object({
				question: Type.String({ maxLength: 200 }),
				intro: Type.Optional(Type.String({ maxLength: 300 })),
				options: Type.Array(OptionSchema, { minItems: 2, maxItems: 5 }),
			}),
			async execute(_id, params) {
				if (!askUiHandler) return askNoUiEnvelope();
				const v = validateQuestions(params);
				if (!v.ok) return askErrorEnvelope(v.message, v.code);
				const p = params as { question: string; intro?: string; options: AskOption[] };
				const rec = p.options.find((o) => o.recommended)?.label;
				return pickEnvelope(p.question, await askUiHandler.runPick(p), rec);
			},
		},
		{
			name: "ask_picks",
			label: "单题多选",
			description: "单题多选 — ONE multi-choice question (2-8 options) in Yoop overlay. Dialog appends its own Note/Other input row.",
			promptSnippet: "Ask the user one multi-choice question (2-8 options)",
			promptGuidelines: FOLLOW_UP_RULES,
			parameters: Type.Object({
				question: Type.String({ maxLength: 200 }),
				intro: Type.Optional(Type.String({ maxLength: 300 })),
				options: Type.Array(OptionSchema, { minItems: 2, maxItems: 8 }),
			}),
			async execute(_id, params) {
				if (!askUiHandler) return askNoUiEnvelope();
				const v = validateQuestions(params);
				if (!v.ok) return askErrorEnvelope(v.message, v.code);
				const p = params as { question: string; intro?: string; options: AskOption[] };
				return picksEnvelope(p.question, await askUiHandler.runPicks(p));
			},
		},
		{
			name: "ask_form",
			label: "单项问卷",
			description: "单项问卷 — up to 4 independent single-choice questions in one tabbed overlay.",
			promptSnippet: "Ask up to 4 independent single-choice questions in one dialog",
			promptGuidelines: FOLLOW_UP_RULES,
			parameters: Type.Object({
				questions: Type.Array(FormQSchema, { minItems: 1, maxItems: 4 }),
			}),
			async execute(_id, params) {
				if (!askUiHandler) return askNoUiEnvelope();
				const v = validateQuestions(params);
				if (!v.ok) return askErrorEnvelope(v.message, v.code);
				const qs = (params as { questions: AskQuestion[] }).questions;
				const r = await askUiHandler.runForm(qs, false);
				if (!r) return { content: [{ type: "text", text: "User declined to answer the questionnaire." }], details: { cancelled: true } };
				return formEnvelope(qs.map((q) => q.question), r.answers);
			},
		},
		{
			name: "ask_poll",
			label: "多项问卷",
			description: "多项问卷 — up to 4 independent multi-choice questions in one tabbed overlay.",
			promptSnippet: "Ask up to 4 independent multi-choice questions in one dialog",
			promptGuidelines: FOLLOW_UP_RULES,
			parameters: Type.Object({
				questions: Type.Array(PollQSchema, { minItems: 1, maxItems: 4 }),
			}),
			async execute(_id, params) {
				if (!askUiHandler) return askNoUiEnvelope();
				const v = validateQuestions(params);
				if (!v.ok) return askErrorEnvelope(v.message, v.code);
				const qs = (params as { questions: AskQuestion[] }).questions;
				const r = await askUiHandler.runForm(qs, true);
				if (!r) return { content: [{ type: "text", text: "User declined to answer the questionnaire." }], details: { cancelled: true } };
				return formEnvelope(qs.map((q) => q.question), r.answers);
			},
		},
		{
			name: "ask_tree",
			label: "分支问卷",
			description: "分支问卷 — decision tree walked one single-choice question per screen; custom answer ends branch.",
			promptSnippet: "Walk a decision tree when later questions depend on earlier answers",
			promptGuidelines: FOLLOW_UP_RULES,
			parameters: Type.Object({
				root: Type.String(),
				nodes: Type.Array(TreeNodeSchema, { minItems: 1, maxItems: 30 }),
			}),
			async execute(_id, params) {
				if (!askUiHandler) return askNoUiEnvelope();
				const v = validateTree(params);
				if (!v.ok) return askErrorEnvelope(v.message, v.code);
				const nodeMap = new Map<string, AskTreeNode>(v.nodes.map((n) => [n.id, n]));
				return treeEnvelope(await askUiHandler.runTree(nodeMap, v.root));
			},
		},
		{
			name: "ask_table",
			label: "表格批阅",
			description: "表格批阅 — review 2-16 rows with 1=✓ 2=✗ 3=? 4=pending and per-row annotations.",
			promptSnippet: "Have the user verdict a table row by row (✓ ✗ ? …)",
			promptGuidelines: FOLLOW_UP_RULES,
			parameters: Type.Object({
				title: Type.Optional(Type.String({ maxLength: 200 })),
				intro: Type.Optional(Type.String({ maxLength: 300 })),
				rows: Type.Array(TableRowSchema, { minItems: 2, maxItems: 16 }),
			}),
			async execute(_id, params) {
				if (!askUiHandler) return askNoUiEnvelope();
				const v = validateTable(params);
				if (!v.ok) return askErrorEnvelope(v.message, v.code);
				const p = params as { title?: string; intro?: string; rows: AskTableRow[] };
				return tableEnvelope(await askUiHandler.runTable(p));
			},
		},
	];
}
