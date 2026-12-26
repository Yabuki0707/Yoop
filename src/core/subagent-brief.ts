import path from "node:path";
import { isPathInside } from "./project.js";

export type SubagentFilesResult =
	| { ok: true; validFiles: string[]; section: string }
	| { ok: false; reason: string };

export function validateAndFormatSubagentFiles(
	files: readonly string[] | undefined,
	projectRoot: string,
): SubagentFilesResult {
	if (!files || files.length === 0) {
		return { ok: true, validFiles: [], section: "" };
	}

	const rootAbs = path.resolve(projectRoot);
	const seen = new Set<string>();
	const validFiles: string[] = [];

	for (const raw of files) {
		const trimmed = typeof raw === "string" ? raw.trim() : "";
		if (!trimmed) continue;
		const resolved = path.isAbsolute(trimmed) ? path.resolve(trimmed) : path.resolve(rootAbs, trimmed);
		if (!isPathInside(resolved, rootAbs)) {
			return { ok: false, reason: `子代理文件清单越界（超出项目目录）：${trimmed}` };
		}
		const rel = path.relative(rootAbs, resolved).replace(/\\/g, "/");
		if (!rel || rel === ".") {
			return { ok: false, reason: `子代理文件清单必须指向具体文件，不能是目录根：${trimmed}` };
		}
		if (!seen.has(rel)) {
			seen.add(rel);
			validFiles.push(rel);
		}
	}

	if (validFiles.length === 0) {
		return { ok: true, validFiles: [], section: "" };
	}

	const listLines = validFiles.map((f) => `- \`${f}\``).join("\n");
	const section = [
		"【主代理指定必读文件清单】",
		"请先用 `read` 读取以下项目内文件，不要自行使用 ls / find / grep 满目录翻找未列出的文件：",
		listLines,
	].join("\n");

	return { ok: true, validFiles, section };
}
