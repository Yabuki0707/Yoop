import fs from "node:fs";
import type { PiSelectItem } from "../../agent/pi-bridge.js";
import { findPresetForRule, getPresetScriptPath } from "../../core/hook-presets.js";
import {
	deleteHookRule,
	getHooksFilePath,
	HOOK_EVENT_METAS,
	listHooksByScope,
	moveHookRuleScope,
	readHooksJsonRaw,
	saveHooksJsonRaw,
	testRunSingleHook,
	toggleHookRule,
	updateHookRule,
	type HookEventName,
	type HookScope,
} from "../../core/hooks.js";
import { c, shortPath } from "../theme.js";
import type { MenuContext } from "./types.js";

export async function editHooksJsonFile(ctx: MenuContext, scope: HookScope): Promise<void> {
	const project = ctx.getProject();
	if (scope === "project" && !project) {
		ctx.appendNotice(ctx.t("hooksProjectRequired"), "warn");
		return;
	}
	const filePath = getHooksFilePath(scope, project?.root);
	const title = scope === "project" ? ctx.t("hooksJsonProjectTitle") : ctx.t("hooksJsonGlobalTitle");
	const cur = readHooksJsonRaw(filePath);
	await ctx.overlays.editPromptFileInteractive(title, filePath, cur, (next) => {
		try {
			saveHooksJsonRaw(filePath, next);
			return true;
		} catch (err) {
			ctx.appendNotice(ctx.t("hooksJsonInvalid", { error: err instanceof Error ? err.message : String(err) }), "err");
			return false;
		}
	});
}

export async function pickHookEvent(
	ctx: MenuContext,
	current?: HookEventName,
): Promise<HookEventName | null> {
	const curIdx = current ? Math.max(0, HOOK_EVENT_METAS.findIndex((m) => m.id === current)) : 0;
	const picked = await ctx.overlays.selectMenu(
		ctx.t("pickHookEventTitle"),
		HOOK_EVENT_METAS.map((m) => ({
			value: m.id,
			label: `${m.id === current ? "● " : "  "}${ctx.t(`hookEvent_${m.id}`)}`,
			description: ctx.t(`hookEventDesc_${m.id}`),
		})),
		{ initialIndex: curIdx, width: "78%" },
	);
	return picked as HookEventName | null;
}

export async function openHookDetail(
	ctx: MenuContext,
	initialScope: HookScope,
	initialIndex: number,
): Promise<void> {
	let scope = initialScope;
	let index = initialIndex;

	while (true) {
		const project = ctx.getProject();
		const list = listHooksByScope(scope, project?.root);
		const entry = list.find((e) => e.index === index);
		if (!entry) return;

		const rule = entry.rule;
		const enabled = rule.enabled !== false;
		const scopeLabel = scope === "project" ? ctx.t("scopeProject") : ctx.t("scopeGlobal");
		const title = rule.name || `${rule.event} #${index + 1}`;
		const preset = findPresetForRule(rule);

		const infoLines = [
			`${c.muted(ctx.t("labelPrefix", { label: ctx.t("status") }))}${enabled ? c.ok(ctx.t("enabled")) : c.subtle(ctx.t("disabled"))}  ${c.muted(ctx.t("labelPrefix", { label: ctx.t("scopeLabel") }))}${c.text(scopeLabel)}`,
			`${c.muted(ctx.t("labelPrefix", { label: ctx.t("eventLabel") }))}${c.text(rule.event)}  ${c.muted(ctx.t("labelPrefix", { label: ctx.t("matcherLabel") }))}${c.text(rule.matcher || "*")}  ${c.muted(ctx.t("labelPrefix", { label: ctx.t("timeoutLabel") }))}${c.text(`${rule.timeoutMs ?? 10_000}ms`)}`,
			`${c.muted(ctx.t("labelPrefix", { label: ctx.t("commandLabel") }))}${c.text(rule.command)}`,
		];
		if (rule.description) {
			infoLines.splice(1, 0, `${c.muted(ctx.t("labelPrefix", { label: ctx.t("descriptionLabel") }))}${c.text(rule.description)}`);
		}

		const actions: Array<PiSelectItem<string>> = [
			{
				value: "toggle",
				label: enabled ? ctx.t("hookToggleDisable") : ctx.t("hookToggleEnable"),
				description: enabled ? ctx.t("hookToggleDisableDesc") : ctx.t("hookToggleEnableDesc"),
			},
			{ value: "edit_name", label: ctx.t("hookEditNameLabel", { name: rule.name || ctx.t("hookUnnamed") }) },
			{ value: "edit_event", label: ctx.t("hookEditEventLabel", { event: rule.event }) },
			{ value: "edit_matcher", label: ctx.t("hookEditMatcherLabel", { matcher: rule.matcher || "*" }), description: ctx.t("hookMatcherExampleDesc") },
			{ value: "edit_command", label: ctx.t("hookEditCommandTitle"), description: ctx.t("hookEditCommandDesc") },
			{ value: "edit_timeout", label: ctx.t("hookEditTimeoutLabel", { timeout: rule.timeoutMs ?? 10_000 }) },
			{ value: "test_run", label: ctx.t("hookTestRunLabel"), description: ctx.t("hookTestRunDesc") },
		];
		if (preset) {
			const scriptPath = getPresetScriptPath(preset);
			actions.push({
				value: "edit_script",
				label: ctx.t("hookEditPresetScript", { file: preset.scriptFile }),
				description: shortPath(scriptPath),
			});
		}
		if (project) {
			actions.push({
				value: "move_scope",
				label: scope === "project" ? ctx.t("hookMoveToGlobal") : ctx.t("hookMoveToProject"),
				description: scope === "project" ? ctx.t("hookMoveToGlobalDesc") : ctx.t("hookMoveToProjectDesc"),
			});
		}
		actions.push(
			{ value: "edit_json", label: ctx.t("hookEditJsonLabel", { scope: scopeLabel }), description: ctx.t("hookEditJsonDesc") },
			{ value: "delete", label: ctx.t("hookDeleteLabel"), description: ctx.t("hookDeleteDesc") },
		);

		const picked = await ctx.overlays.selectMenu(title, actions, {
			subtitle: shortPath(entry.filePath),
			headerNode: new ctx.tuiLib.Text(infoLines.join("\n"), 0, 0),
			width: "82%",
		});
		if (!picked) return;

		if (picked === "toggle") {
			const next = toggleHookRule(scope, project?.root, index);
			ctx.appendNotice(
				ctx.t("settingValueNotice", { label: title, value: next ? ctx.t("enabled") : ctx.t("disabled") }),
				"ok",
			);
		} else if (picked === "edit_name") {
			const next = await ctx.overlays.promptTextInput(ctx.t("hookNamePromptTitle"), {
				initialValue: rule.name ?? "",
				subtitle: ctx.t("hookNameExample"),
			});
			if (next !== null) {
				updateHookRule(scope, project?.root, index, { name: next || undefined });
				ctx.appendNotice(ctx.t("hookNameUpdated"), "ok");
			}
		} else if (picked === "edit_event") {
			const next = await pickHookEvent(ctx, rule.event);
			if (next) {
				updateHookRule(scope, project?.root, index, { event: next });
				ctx.appendNotice(ctx.t("hookEventUpdated", { event: next }), "ok");
			}
		} else if (picked === "edit_matcher") {
			const next = await ctx.overlays.promptTextInput(ctx.t("hookMatcherPromptTitle"), {
				initialValue: rule.matcher ?? "*",
				subtitle: "*.md|*.txt",
			});
			if (next !== null) {
				updateHookRule(scope, project?.root, index, { matcher: next.trim() || undefined });
				ctx.appendNotice(ctx.t("hookMatcherUpdated"), "ok");
			}
		} else if (picked === "edit_command") {
			const next = await ctx.overlays.editTextInlineModal(ctx.t("hookEditCommandTitle"), title, rule.command);
			if (next !== null && next.trim()) {
				updateHookRule(scope, project?.root, index, { command: next.trim() });
				ctx.appendNotice(ctx.t("hookCommandUpdated"), "ok");
			}
		} else if (picked === "edit_timeout") {
			const next = await ctx.overlays.promptTextInput(ctx.t("hookTimeoutPromptTitle"), {
				initialValue: String(rule.timeoutMs ?? 10_000),
				subtitle: ctx.t("hookTimeoutExample"),
			});
			if (next !== null) {
				const num = Number(next.trim());
				if (Number.isFinite(num) && num >= 500) {
					updateHookRule(scope, project?.root, index, { timeoutMs: Math.floor(num) });
					ctx.appendNotice(ctx.t("hookTimeoutUpdated", { ms: Math.floor(num) }), "ok");
				} else {
					ctx.appendNotice(ctx.t("hookTimeoutInvalid"), "warn");
				}
			}
		} else if (picked === "test_run") {
			const runRoot = project?.root ?? process.cwd();
			const res = testRunSingleHook(rule, runRoot);
			const result = res.blocked
				? ctx.t("hookTestResultBlocked")
				: res.ok
					? ctx.t("hookTestResultOk")
					: ctx.t("hookTestResultFailed", { code: res.exitCode });
			const summary = [
				ctx.t("hookTestResultLine", { result }),
				ctx.t("hookTestDurationLine", { ms: res.durationMs }),
				ctx.t("hookTestStdoutLine", { output: res.stdout || ctx.t("hookTestEmptyOutput") }),
				...(res.stderr ? [ctx.t("hookTestStderrLine", { output: res.stderr })] : []),
			].join("\n\n");
			await ctx.overlays.showPreview(ctx.t("hookTestPreviewTitle", { title }), summary);
		} else if (picked === "edit_script" && preset) {
			const scriptPath = getPresetScriptPath(preset);
			const cur = fs.existsSync(scriptPath) ? fs.readFileSync(scriptPath, "utf8") : "";
			await ctx.overlays.editPromptFileInteractive(preset.scriptFile, scriptPath, cur, (next) => {
				fs.writeFileSync(scriptPath, next, "utf8");
				return true;
			});
		} else if (picked === "move_scope" && project) {
			const moved = moveHookRuleScope(scope, project.root, index);
			scope = moved.scope;
			index = moved.index;
			ctx.appendNotice(
				scope === "project" ? ctx.t("hookMovedToProjectNotice") : ctx.t("hookMovedToGlobalNotice"),
				"ok",
			);
		} else if (picked === "edit_json") {
			await editHooksJsonFile(ctx, scope);
		} else if (picked === "delete") {
			const ok = await ctx.overlays.confirmDialog(ctx.t("hookDeleteDialogTitle"), ctx.t("hookDeleteConfirm", { title }));
			if (ok) {
				deleteHookRule(scope, project?.root, index);
				ctx.appendNotice(ctx.t("hookDeletedNotice", { title }), "ok");
				return;
			}
		}
	}
}
