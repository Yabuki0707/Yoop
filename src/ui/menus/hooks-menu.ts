import type { PiSelectItem } from "../../agent/pi-bridge.js";
import { buildHookRuleFromPreset, ensureDefaultHookScripts, HOOK_PRESETS } from "../../core/hook-presets.js";
import { addHookRule, listAllHooks, toggleHookRule, type HookScope } from "../../core/hooks.js";
import { editHooksJsonFile, openHookDetail, pickHookEvent } from "./hook-detail-menu.js";
import type { MenuContext } from "./types.js";

async function pickTargetScope(ctx: MenuContext, title: string): Promise<HookScope | null> {
	const project = ctx.getProject();
	if (!project) return "global";
	const picked = await ctx.overlays.selectMenu(title, [
		{ value: "project", label: `当前项目 (${project.config.name})`, description: ".yoop/hooks.json" },
		{ value: "global", label: "全局（所有项目生效）", description: "~/.yoop/hooks.json" },
	]);
	return picked as HookScope | null;
}

async function addPresetHookFlow(ctx: MenuContext): Promise<void> {
	ensureDefaultHookScripts();
	const project = ctx.getProject();
	const existingIds = new Set(listAllHooks(project?.root).map((e) => e.rule.id).filter(Boolean));

	const presetId = await ctx.overlays.selectMenu(
		"添加预置 Hook",
		HOOK_PRESETS.map((p) => {
			const tag = p.audience === "ai" ? "提醒 AI" : "仅提醒用户";
			const installed = existingIds.has(p.id) ? " · 已添加" : "";
			return {
				value: p.id,
				label: `${p.name}  [${tag}]${installed}`,
				description: `${p.event} · ${p.matcher} · ${p.description}`,
			};
		}),
		{ width: "86%" },
	);
	if (!presetId) return;

	const scope = await pickTargetScope(ctx, "选择安装位置");
	if (!scope) return;

	const rule = buildHookRuleFromPreset(presetId);
	const added = addHookRule(scope, project?.root, rule);
	ctx.appendNotice(
		`已添加预置 Hook「${rule.name}」到${scope === "project" ? "当前项目" : "全局"}`,
		"ok",
	);
	await openHookDetail(ctx, added.scope, added.index);
}

async function createCustomHookFlow(ctx: MenuContext): Promise<void> {
	const project = ctx.getProject();
	const scope = await pickTargetScope(ctx, "新建 Hook · 选择作用域");
	if (!scope) return;

	const name = await ctx.overlays.promptTextInput("Hook 名称", {
		subtitle: "例如：章节格式检查",
	});
	if (name === null) return;

	const event = await pickHookEvent(ctx, "post_write");
	if (!event) return;

	const defaultMatcher = event === "post_write" || event === "pre_tool_use" ? "*.md" : "*";
	const matcher = await ctx.overlays.promptTextInput("匹配规则 matcher（留空或 * 表示全部）", {
		initialValue: defaultMatcher,
		subtitle: "*.md|*.txt",
	});
	if (matcher === null) return;

	const command = await ctx.overlays.editTextInlineModal(
		"执行命令 (command)",
		`${event} · stdin 会收到 JSON payload`,
		"",
	);
	if (command === null || !command.trim()) {
		ctx.appendNotice("已取消：命令不能为空", "warn");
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
	ctx.appendNotice(`已新建 Hook：${added.rule.name || added.rule.event}`, "ok");
}

async function editRawJsonFlow(ctx: MenuContext): Promise<void> {
	const scope = await pickTargetScope(ctx, "选择要编辑的 hooks.json");
	if (!scope) return;
	await editHooksJsonFile(ctx, scope);
}

export async function runHooksMenu(ctx: MenuContext): Promise<void> {
	ensureDefaultHookScripts();
	let cursorIndex = 0;

	while (true) {
		const project = ctx.getProject();
		const entries = listAllHooks(project?.root);

		const items: Array<PiSelectItem<string>> = entries.map((e) => {
			const enabled = e.rule.enabled !== false;
			const scopeTag = e.scope === "project" ? "项目" : "全局";
			const name = e.rule.name || e.rule.command.slice(0, 32);
			return {
				value: `hook:${e.scope}:${e.index}`,
				label: `${enabled ? "[✓]" : "[ ]"} [${scopeTag}] ${name}`,
				description: `${e.rule.event} · ${e.rule.matcher || "*"}${e.rule.description ? ` · ${e.rule.description}` : ""}`,
			};
		});

		items.push(
			{ value: "__add_preset__", label: "＋ 从预置模板添加 Hook", description: `内置 ${HOOK_PRESETS.length} 个常用写作 Hook` },
			{ value: "__add_custom__", label: "＋ 新建自定义 Hook", description: "终端内向导配置" },
			{ value: "__edit_json__", label: "✎ 编辑 hooks.json", description: "终端内编辑 / 外部编辑器打开" },
		);

		const activeCount = entries.filter((e) => e.rule.enabled !== false).length;
		const picked = await ctx.overlays.selectMenu("Hooks 生命周期钩子", items, {
			subtitle: `已启用 ${activeCount} / 共 ${entries.length} 条`,
			initialIndex: Math.min(cursorIndex, Math.max(0, items.length - 1)),
			footerHint: "↑↓ 移动 · Space 启停 · Enter 详情/操作 · Esc 返回",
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
			ctx.appendNotice(`${label}：${next ? "已启用" : "已禁用"}`, "ok");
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
