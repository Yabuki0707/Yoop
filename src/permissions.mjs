import path from "node:path";
import { isPathInside } from "./project.mjs";

export const PERMISSION_TIERS = [
	{
		id: "readonly",
		label: "只读",
		description: "仅读项目文件",
	},
	{
		id: "ask",
		label: "允许后修改",
		description: "写/改前确认，禁用 bash",
	},
	{
		id: "auto",
		label: "自主",
		description: "项目内直改（bash 见 /setting）",
	},
];

export function getPermissionMeta(tier) {
	return PERMISSION_TIERS.find((t) => t.id === tier) || PERMISSION_TIERS[1];
}

export function getActiveToolNamesForTier(tier, autoAllowBash = false) {
	if (tier === "readonly") return ["read", "ls", "find", "grep", "subagent"];
	if (tier === "ask") return ["read", "ls", "find", "grep", "write", "edit", "subagent"]; // bash is HARD disabled in ask tier
	if (tier === "auto") {
		return autoAllowBash
			? ["read", "ls", "find", "grep", "write", "edit", "bash", "subagent"]
			: ["read", "ls", "find", "grep", "write", "edit", "subagent"];
	}
	return ["read", "ls", "find", "grep", "write", "edit", "subagent"];
}

export function resolveToolPath(inputPath, projectRoot) {
	if (!inputPath || typeof inputPath !== "string") return null;
	return path.isAbsolute(inputPath) ? path.resolve(inputPath) : path.resolve(projectRoot, inputPath);
}

/**
 * Evaluate whether a tool call is allowed, needs confirmation, or must be blocked.
 * Returns: { action: "allow" | "block" | "confirm", reason?: string, summary?: string }
 */
export function evaluateToolPermission({ toolName, input, tier, projectRoot, autoAllowBash = false }) {
	const name = String(toolName || "").toLowerCase();

	if (name === "subagent") {
		return { action: "allow" };
	}

	if (name === "bash" || name === "powershell") {
		if (tier === "readonly") {
			return { action: "block", reason: "只读档禁用 bash" };
		}
		if (tier === "ask") {
			return { action: "block", reason: "允许后修改档禁用 bash" };
		}
		if (!autoAllowBash) {
			return { action: "block", reason: "自主档默认关闭 bash（/setting 开启）" };
		}
		return { action: "allow" };
	}

	if (name === "read" || name === "ls" || name === "find" || name === "grep") {
		const target = resolveToolPath(input?.path, projectRoot);
		if (target && !isPathInside(target, projectRoot)) {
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
			const detail =
				name === "write"
					? `write ${rel} (${String(input?.content ?? "").length} 字)`
					: `edit ${rel}`;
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
