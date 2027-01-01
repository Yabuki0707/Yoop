import type { PiSelectItem } from "../../agent/pi-bridge.js";
import { buildHookRuleFromPreset, ensureDefaultHookScripts, HOOK_PRESETS } from "../../core/hook-presets.js";
import { addHookRule, listAllHooks, toggleHookRule, type HookScope } from "../../core/hooks.js";
import { isProjectHooksTrusted, trustProjectHooks } from "../../core/project-trust.js";
import { editHooksJsonFile, openHookDetail, pickHookEvent } from "./hook-detail-menu.js";
import type { MenuContext } from "./types.js";

async function pickTargetScope(ctx: MenuContext, title: string): Promise<HookScope | null> {
	const project = ctx.getProject();
	if (!project) return "global";
	const picked = await ctx.overlays.selectMenu(title, [
		{ value: "project", label: ctx.t("hooksScopeProjectLabel", { name: project.config.name }), description: ".yoop/hooks.json" },
		{ value: "global", label: ctx.t("hooksScopeGlobalLabel"), description: "~/.yoop/hooks.json" },
	]);
	return picked as HookScope | null;
}

async function addPresetHookFlow(ctx: MenuContext): Promise<void> {
	ensureDefaultHookScripts();
	const project = ctx.getProject();
	const existingIds = new Set(listAllHooks(project?.root).map((e) => e.rule.id).filter(Boolean));

	const presetId = await ctx.overlays.selectMenu(
		ctx.t("addPresetHookTitle"),
		HOOK_PRESETS.map((p) => {
			const tag = p.audience === "ai" ? ctx.t("hookAudienceAi") : ctx.t("hookAudienceUser");
			const installed = existingIds.has(p.id) ? ctx.t("hookInstalledTag") : "";
			return {
				value: p.id,
				label: `${p.name}  [${tag}]${installed}`,
				description: `${p.event} · ${p.matcher} · ${p.description}`,
			};
		}),
		{ width: "86%" },
	);
	if (!presetId) return;

	const scope = await pickTargetScope(ctx, ctx.t("hookPickInstallScope"));
	if (!scope) return;

	const rule = buildHookRuleFromPreset(presetId);
	const added = addHookRule(scope, project?.root, rule);
	ctx.appendNotice(
		ctx.t("hookPresetAddedNotice", {
			name: rule.name ?? rule.event,
			scope: scope === "project" ? ctx.t("currentProject") : ctx.t("globalScope"),
		}),
		"ok",
	);
	await openHookDetail(ctx, added.scope, added.index);
}

async function createCustomHookFlow(ctx: MenuContext): Promise<void> {
	const project = ctx.getProject();
	const scope = await pickTargetScope(ctx, ctx.t("hookNewScopeTitle"));
	if (!scope) return;

	const name = await ctx.overlays.promptTextInput(ctx.t("hookNamePromptTitle"), {
		subtitle: ctx.t("hookNameExampleCustom"),
	});
	if (name === null) return;

	const event = await pickHookEvent(ctx, "post_write");
	if (!event) return;

	const defaultMatcher = event === "post_write" || event === "pre_tool_use" ? "*.md" : "*";
	const matcher = await ctx.overlays.promptTextInput(ctx.t("hookMatcherPromptTitle"), {
		initialValue: defaultMatcher,
		subtitle: "*.md|*.txt",
	});
	if (matcher === null) return;

	const command = await ctx.overlays.editTextInlineModal(
		ctx.t("hookCommandPromptTitle"),
		ctx.t("hookCommandSubtitle", { event }),
		"",
	);
	if (command === null || !command.trim()) {
		ctx.appendNotice(ctx.t("hookCommandEmpty"), "warn");
		return;
	}

	const added = addHookRule(scope, project?.root, {
		name: name.trim() || undefined,
		event,
		matcher: matcher.trim() || undefined,
		command: command.trim(),
		timeoutMs: 10_000,
		enabled: true,
	});
	ctx.appendNotice(ctx.t("hookCreatedNotice", { name: added.rule.name || added.rule.event }), "ok");
}

async function editRawJsonFlow(ctx: MenuContext): Promise<void> {
	const scope = await pickTargetScope(ctx, ctx.t("hookEditJsonPickScope"));
	if (!scope) return;
	await editHooksJsonFile(ctx, scope);
}

export async function runHooksMenu(ctx: MenuContext): Promise<void> {
	ensureDefaultHookScripts();
	let cursorIndex = 0;

	while (true) {
		const project = ctx.getProject();
		const entries = listAllHooks(project?.root);
		const projectTrusted = project ? isProjectHooksTrusted(project.root) : false;

		const items: Array<PiSelectItem<string>> = entries.map((e) => {
			const enabled = e.rule.enabled !== false;
			const scopeTag = e.scope === "project" ? ctx.t("scopeProject") : ctx.t("scopeGlobal");
			const name = e.rule.name || e.rule.command.slice(0, 32);
			return {
				value: `hook:${e.scope}:${e.index}`,
				label: `${enabled ? "[✓]" : "[ ]"} [${scopeTag}] ${name}`,
				description: `${e.rule.event} · ${e.rule.matcher || "*"}${e.rule.description ? ` · ${e.rule.description}` : ""}`,
			};
		});

		if (project && !projectTrusted) {
			items.push({
				value: "__trust_project__",
				label: ctx.t("hookTrustProjectLabel"),
				description: ctx.t("hookTrustProjectDesc"),
			});
		}
		items.push(
			{ value: "__add_preset__", label: ctx.t("hookAddPresetLabel"), description: ctx.t("hookAddPresetDesc", { n: HOOK_PRESETS.length }) },
			{ value: "__add_custom__", label: ctx.t("hookAddCustomLabel"), description: ctx.t("hookAddCustomDesc") },
			{ value: "__edit_json__", label: ctx.t("hookEditJsonMenuLabel"), description: ctx.t("hookEditJsonMenuDesc") },
		);

		const activeCount = entries.filter((e) => e.rule.enabled !== false).length;
		const trustTag = project
			? ctx.t("hookTrustTag", { state: projectTrusted ? ctx.t("hookTrustedWord") : ctx.t("hookUntrustedWord") })
			: "";
		const picked = await ctx.overlays.selectMenu(ctx.t("hooksMenuTitle"), items, {
			subtitle: ctx.t("hooksMenuSubtitle", { active: activeCount, total: entries.length, trustTag }),
			initialIndex: Math.min(cursorIndex, Math.max(0, items.length - 1)),
			footerHint: ctx.t("hooksMenuFooter"),
			width: "86%",
			onKey: (data, selectList) => {
				const sel = selectList.getSelectedItem();
				if (sel) {
					const idx = items.findIndex((it) => it.value === sel.value);
					if (idx >= 0) cursorIndex = idx;
				}
				if (ctx.tuiLib.matchesKey(data, ctx.tuiLib.Key.space)) {
					if (!sel || !sel.value.startsWith("hook:")) return { consume: true };
					return { finish: `__toggle__:${sel.value}` };
				}
				return undefined;
			},
		});
		if (!picked) return;

		if (picked.startsWith("__toggle__:hook:")) {
			const [, scopeStr, idxStr] = picked.slice("__toggle__:".length).split(":");
			const scope = scopeStr as HookScope;
			const idx = Number(idxStr);
			const next = toggleHookRule(scope, project?.root, idx);
			const hit = entries.find((e) => e.scope === scope && e.index === idx);
			const label = hit?.rule.name || hit?.rule.event || "Hook";
			ctx.appendNotice(
				ctx.t("settingValueNotice", { label, value: next ? ctx.t("enabled") : ctx.t("disabled") }),
				"ok",
			);
			continue;
		}
		if (picked === "__trust_project__") {
			if (project) {
				trustProjectHooks(project.root);
				ctx.appendNotice(ctx.t("hookTrustedNotice", { root: project.root }), "ok");
			}
			continue;
		}
		if (picked === "__add_preset__") {
			await addPresetHookFlow(ctx);
			continue;
		}
		if (picked === "__add_custom__") {
			await createCustomHookFlow(ctx);
			continue;
		}
		if (picked === "__edit_json__") {
			await editRawJsonFlow(ctx);
			continue;
		}
		if (picked.startsWith("hook:")) {
			const [, scopeStr, idxStr] = picked.split(":");
			await openHookDetail(ctx, scopeStr as HookScope, Number(idxStr));
		}
	}
}
