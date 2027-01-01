import { t, type TranslateVars } from "../../core/i18n.js";
import type { LanguageCode } from "../../core/types.js";

export const ASK_STR_KEYS = [
	"badge.recommended",
	"ph.note",
	"ph.other",
	"ph.hint",
	"ph.table.note",
	"hint.single",
	"hint.multi",
	"hint.form",
	"hint.tree",
	"hint.table",
	"hint.submit",
	"submit.label",
	"submit.cancel",
	"review.heading",
	"review.unanswered",
	"review.answered",
	"review.note",
	"review.none",
	"sep.list",
	"notice.void",
	"notice.void.one",
	"leads.end",
	"leads.next",
	"tree.progress",
	"flash.needtext",
	"flash.needchoice",
	"flash.escagain",
	"flash.notehint",
	"review.unanswered.count",
	"flash.markedall",
	"scroll.up",
	"scroll.down",
	"form.page",
	"title.pick",
	"title.picks",
	"title.form",
	"title.poll",
	"title.tree",
	"title.table",
] as const;

export type AskStrKey = (typeof ASK_STR_KEYS)[number];

export function askT(lang: LanguageCode, key: AskStrKey, vars?: TranslateVars): string {
	return t(lang, `ask.${key}`, vars);
}
