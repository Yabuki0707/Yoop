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
		ctx.appendNotice("请先打开项目再编辑项目 Hooks", "warn");
		return;
	}
	const filePath = getHooksFilePath(scope, project?.root);
	const title = scope === "project" ? "项目 hooks.json" : "全局 hooks.json";
	const cur = readHooksJsonRaw(filePath);
	await ctx.overlays.editPromptFileInteractive(title, filePath, cur, (next) => {
		try {
			saveHooksJsonRaw(filePath, next);
			return true;
		} catch (err) {
			ctx.appendNotice(`hooks.json 校验失败：${err instanceof Error ? err.message : String(err)}`, "err");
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
		"选择触发时机 (event)",
		HOOK_EVENT_METAS.map((m) => ({
			value: m.id,
			label: `${m.id === current ? "● " : "  "}${m.label}`,
			description: m.description,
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
		const entry = list[index];
		if (!entry) return;

		const rule = entry.rule;
		const enabled = rule.enabled !== false;
		const scopeLabel = scope === "project" ? "项目" : "全局";
		const title = rule.name || `${rule.event} #${index + 1}`;
		const preset = findPresetForRule(rule);

		const infoLines = [
			`${c.muted("状态：")}${enabled ? c.ok("已启用") : c.subtle("已禁用")}  ${c.muted("作用域：")}${c.text(scopeLabel)}`,
			`${c.muted("时机：")}${c.text(rule.event)}  ${c.muted("匹配：")}${c.text(rule.matcher || "*")}  ${c.muted("超时：")}${c.text(`${rule.timeoutMs ?? 10_000}ms`)}`,
			`${c.muted("命令：")}${c.text(rule.command)}`,
		];
		if (rule.description) {
			infoLines.splice(1, 0, `${c.muted("说明：")}${c.text(rule.description)}`);
		}

		const actions: Array<PiSelectItem<string>> = [
			{
				value: "toggle",
				label: enabled ? "禁用此 Hook" : "启用此 Hook",
				description: enabled ? "保留配置但不触发" : "立即生效",
			},
			{ value: "edit_name", label: `修改名称：${rule.name || "（未命名）"}` },
			{ value: "edit_event", label: `修改触发时机：${rule.event}` },
			{ value: "edit_matcher", label: `修改匹配规则：${rule.matcher || "*"}`, description: "如 *.md|*.txt 或 *" },
			{ value: "edit_command", label: "修改执行命令", description: "终端内多行编辑" },
			{ value: "edit_timeout", label: `修改超时时间：${rule.timeoutMs ?? 10_000}ms` },
			{ value: "test_run", label: "试跑一次", description: "立即执行并查看退出码与输出" },
		];
		if (preset) {
			const scriptPath = getPresetScriptPath(preset);
			actions.push({
				value: "edit_script",
				label: `编辑预置脚本 (${preset.scriptFile})`,
				description: shortPath(scriptPath),
			});
		}
		if (project) {
			actions.push({
				value: "move_scope",
				label: scope === "project" ? "移动到全局 Hooks" : "移动到当前项目 Hooks",
				description: scope === "project" ? "对所有项目生效" : "仅对当前项目生效",
			});
		}
		actions.push(
			{ value: "edit_json", label: `编辑所属 ${scopeLabel} hooks.json`, description: "终端内 / 外部编辑器" },
			{ value: "delete", label: "删除此 Hook", description: "从配置文件中移除" },
		);

		const picked = await ctx.overlays.selectMenu(title, actions, {
			subtitle: shortPath(entry.filePath),
			headerNode: new ctx.tuiLib.Text(infoLines.join("\n"), 0, 0),
			width: "82%",
		});
		if (!picked) return;

		if (picked === "toggle") {
			const next = toggleHookRule(scope, project?.root, index);
			ctx.appendNotice(`${title}：${next ? "已启用" : "已禁用"}`, "ok");
		} else if (picked === "edit_name") {
			const next = await ctx.overlays.promptTextInput("Hook 名称", {
				initialValue: rule.name ?? "",
				subtitle: "例如：中文标点体检",
			});
			if (next !== null) {
				updateHookRule(scope, project?.root, index, { name: next || undefined });
				ctx.appendNotice("已更新 Hook 名称", "ok");
			}
		} else if (picked === "edit_event") {
			const next = await pickHookEvent(ctx, rule.event);
			if (next) {
				updateHookRule(scope, project?.root, index, { event: next });
				ctx.appendNotice(`已更新触发时机：${next}`, "ok");
			}
		} else if (picked === "edit_matcher") {
			const next = await ctx.overlays.promptTextInput("匹配规则 matcher（留空或 * 表示全部）", {
				initialValue: rule.matcher ?? "*",
				subtitle: "*.md|*.txt",
			});
			if (next !== null) {
				updateHookRule(scope, project?.root, index, { matcher: next.trim() || undefined });
				ctx.appendNotice("已更新匹配规则", "ok");
			}
		} else if (picked === "edit_command") {
			const next = await ctx.overlays.editTextInlineModal("修改执行命令", title, rule.command);
			if (next !== null && next.trim()) {
				updateHookRule(scope, project?.root, index, { command: next.trim() });
				ctx.appendNotice("已更新执行命令", "ok");
			}
		} else if (picked === "edit_timeout") {
			const next = await ctx.overlays.promptTextInput("超时时间（毫秒，默认 10000）", {
				initialValue: String(rule.timeoutMs ?? 10_000),
				subtitle: "例如：5000 或 10000",
			});
			if (next !== null) {
				const num = Number(next.trim());
				if (Number.isFinite(num) && num >= 500) {
					updateHookRule(scope, project?.root, index, { timeoutMs: Math.floor(num) });
					ctx.appendNotice(`已更新超时：${Math.floor(num)}ms`, "ok");
				} else {
					ctx.appendNotice("请输入 ≥ 500 的数字", "warn");
				}
			}
		} else if (picked === "test_run") {
			const runRoot = project?.root ?? process.cwd();
			const res = testRunSingleHook(rule, runRoot);
			const summary = [
				`- **结果**：${res.blocked ? "已拦截 (pre_tool_use)" : res.ok ? "成功 (exit 0)" : `失败 (exit ${res.exitCode})`}`,
				`- **耗时**：${res.durationMs}ms`,
				`- **标准输出 (stdout)**：\n\n\`\`\`\n${res.stdout || "（空 · 静默通过）"}\n\`\`\``,
				...(res.stderr ? [`- **标准错误 (stderr)**：\n\n\`\`\`\n${res.stderr}\n\`\`\``] : []),
			].join("\n\n");
			await ctx.overlays.showPreview(`试跑结果 · ${title}`, summary);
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
			ctx.appendNotice(`已移动到${scope === "project" ? "当前项目" : "全局"} Hooks`, "ok");
		} else if (picked === "edit_json") {
			await editHooksJsonFile(ctx, scope);
		} else if (picked === "delete") {
			const ok = await ctx.overlays.confirmDialog("删除 Hook", `确认删除「${title}」？`);
			if (ok) {
				deleteHookRule(scope, project?.root, index);
				ctx.appendNotice(`已删除 Hook：${title}`, "ok");
				return;
			}
		}
	}
}
