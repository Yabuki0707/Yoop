import path from "node:path";
import { ASK_TOOL_NAMES } from "./ask-schema.js";
import { isPathInside, resolveToolPath } from "./path-safety.js";
import type { PermissionTier, PermissionTierMeta, ToolPermissionVerdict } from "./types.js";

export { resolveToolPath };

export const PERMISSION_TIERS: readonly PermissionTierMeta[] = [
	{
		id: "readonly",
		label: "只读",
		description: "仅读项目文件，禁用写入与 bash",
	},
	{
		id: "ask",
		label: "允许后修改",
		description: "写/改与 bash 前确认",
	},
	{
		id: "auto",
		label: "自主",
		description: "项目内直改并允许 bash",
	},
];

export function getPermissionMeta(tier: PermissionTier): PermissionTierMeta {
	return PERMISSION_TIERS.find((t) => t.id === tier) ?? PERMISSION_TIERS[1]!;
}

export function getActiveToolNamesForTier(tier: PermissionTier, includeInteractive = false): string[] {
	let base: string[];
	switch (tier) {
		case "readonly":
			base = ["read", "ls", "find", "grep", "text_stats", "subagent"];
			break;
		case "ask":
		case "auto":
			base = ["read", "ls", "find", "grep", "text_stats", "write", "edit", "bash", "subagent", "send_message"];
			break;
		default: {
			const _never: never = tier;
			void _never;
			return [];
		}
	}
	return includeInteractive ? [...base, ...ASK_TOOL_NAMES] : base;
}

export interface EvaluatePermissionParams {
	toolName: string;
	input?: Record<string, unknown> | undefined;
	tier: PermissionTier;
	projectRoot: string;
	extraReadRoots?: readonly string[] | undefined;
}

function blockUnknownTier(tier: never): ToolPermissionVerdict {
	return { action: "block", reason: `未知权限档位：${String(tier)}` };
}

export function evaluateToolPermission({
	toolName,
	input,
	tier,
	projectRoot,
	extraReadRoots,
}: EvaluatePermissionParams): ToolPermissionVerdict {
	const name = String(toolName || "").toLowerCase();

	if (name === "subagent" || (ASK_TOOL_NAMES as readonly string[]).includes(name)) {
		return { action: "allow" };
	}

	if (name === "send_message") {
		switch (tier) {
			case "readonly":
				return { action: "block", reason: "只读档禁止发送跨会话消息" };
			case "ask": {
				const to = String(input?.to ?? "").trim();
				const message = String(input?.message ?? "").trim();
				return {
					action: "confirm",
					summary: `发送跨会话消息到 ${to || "（未提供）"}：\n${message}`,
					target: to || "send_message",
					toolName: "send_message",
				};
			}
			case "auto":
				return { action: "allow" };
			default: {
				const _never: never = tier;
				return blockUnknownTier(_never);
			}
		}
	}

	if (name === "bash" || name === "powershell") {
		switch (tier) {
			case "readonly":
				return { action: "block", reason: "只读档禁用 bash" };
			case "ask": {
				const cmd = String(input?.command ?? "").trim();
				return {
					action: "confirm",
					summary: `$ ${cmd}`,
					target: cmd || "bash",
					toolName: "bash",
				};
			}
			case "auto":
				return { action: "allow" };
			default: {
				const _never: never = tier;
				return blockUnknownTier(_never);
			}
		}
	}

	if (name === "read" || name === "ls" || name === "find" || name === "grep" || name === "text_stats") {
		const rawPath = input?.path;
		const target = resolveToolPath(rawPath, projectRoot);
		if (typeof rawPath === "string" && rawPath.trim() && !target) {
			return { action: "block", reason: `无法解析路径：${rawPath}` };
		}
		const insideProject = target ? isPathInside(target, projectRoot) : true;
		const insideExtraRead =
			target && Array.isArray(extraReadRoots)
				? extraReadRoots.some((root) => isPathInside(target, root))
				: false;
		if (target && !insideProject && !insideExtraRead) {
			return { action: "block", reason: `越界访问：${target}` };
		}
		return { action: "allow" };
	}

	if (name === "write" || name === "edit") {
		const target = resolveToolPath(input?.path, projectRoot);
		if (!target) {
			return { action: "block", reason: "缺少文件路径" };
		}
		if (!isPathInside(target, projectRoot)) {
			return { action: "block", reason: `越界修改：${target}` };
		}
		const rel = path.relative(path.resolve(projectRoot), target) || path.basename(target);
		switch (tier) {
			case "readonly":
				return { action: "block", reason: "只读档禁止写入" };
			case "ask": {
				const contentLen = String(input?.content ?? "").length;
				const detail = name === "write" ? `write ${rel} (${contentLen} 字)` : `edit ${rel}`;
				return {
					action: "confirm",
					summary: detail,
					target: rel,
					toolName: name,
				};
			}
			case "auto":
				return { action: "allow" };
			default: {
				const _never: never = tier;
				return blockUnknownTier(_never);
			}
		}
	}

	return { action: "block", reason: `未开放工具：${toolName}` };
}
