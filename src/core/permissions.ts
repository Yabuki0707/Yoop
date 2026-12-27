import path from "node:path";
import { ASK_TOOL_NAMES } from "./ask-schema.js";
import { isPathInside } from "./project.js";
import type { PermissionTier, PermissionTierMeta, ToolPermissionVerdict } from "./types.js";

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

export function getPermissionMeta(tier: PermissionTier | string | undefined): PermissionTierMeta {
	return PERMISSION_TIERS.find((t) => t.id === tier) ?? PERMISSION_TIERS[1]!;
}

export function getActiveToolNamesForTier(tier: PermissionTier, includeInteractive = false): string[] {
	const base =
		tier === "readonly"
			? ["read", "ls", "find", "grep", "text_stats", "subagent", "send_message"]
			: ["read", "ls", "find", "grep", "text_stats", "write", "edit", "bash", "subagent", "send_message"];
	return includeInteractive ? [...base, ...ASK_TOOL_NAMES] : base;
}

export function resolveToolPath(inputPath: unknown, projectRoot: string): string | null {
	if (!inputPath || typeof inputPath !== "string") return null;
	return path.isAbsolute(inputPath) ? path.resolve(inputPath) : path.resolve(projectRoot, inputPath);
}

export interface EvaluatePermissionParams {
	toolName: string;
	input?: Record<string, unknown> | undefined;
	tier: PermissionTier;
	projectRoot: string;
	extraReadRoots?: readonly string[] | undefined;
}

export function evaluateToolPermission({
	toolName,
	input,
	tier,
	projectRoot,
	extraReadRoots,
}: EvaluatePermissionParams): ToolPermissionVerdict {
	const name = String(toolName || "").toLowerCase();

	if (name === "subagent" || name === "send_message" || (ASK_TOOL_NAMES as readonly string[]).includes(name)) {
		return { action: "allow" };
	}

	if (name === "bash" || name === "powershell") {
		if (tier === "readonly") {
			return { action: "block", reason: "只读档禁用 bash" };
		}
		if (tier === "ask") {
			const cmd = String(input?.command ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
			return {
				action: "confirm",
				summary: `$ ${cmd}`,
				target: cmd || "bash",
				toolName: "bash",
			};
		}
		return { action: "allow" };
	}

	if (name === "read" || name === "ls" || name === "find" || name === "grep" || name === "text_stats") {
		const target = resolveToolPath(input?.path, projectRoot);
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
		if (tier === "readonly") {
			return { action: "block", reason: "只读档禁止写入" };
		}
		const rel = path.relative(path.resolve(projectRoot), target) || path.basename(target);
		if (tier === "ask") {
			const contentLen = String(input?.content ?? "").length;
			const detail = name === "write" ? `write ${rel} (${contentLen} 字)` : `edit ${rel}`;
			return {
				action: "confirm",
				summary: detail,
				target: rel,
				toolName: name,
			};
		}
		return { action: "allow" };
	}

	return { action: "block", reason: `未开放工具：${toolName}` };
}
