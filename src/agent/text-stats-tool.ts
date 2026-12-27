import fs from "node:fs";
import path from "node:path";
import { loadTypeBox, type PiCustomTool } from "./pi-bridge.js";
import { resolveToolPath } from "../core/permissions.js";
import { isPathInside } from "../core/project.js";
import { analyzeTextStats, formatTextStatsReport } from "../core/text-stats.js";

export interface TextStatsToolParams {
	path?: string;
	text?: string;
	excludeHeadings?: boolean;
}

const SKIP_DIRS = new Set([".git", ".yoop", "node_modules", "dist"]);
const TEXT_EXTS = new Set([".md", ".txt", ".markdown"]);

function collectTextFiles(dir: string, maxFiles = 200): string[] {
	const out: string[] = [];
	const walk = (cur: string): void => {
		if (out.length >= maxFiles) return;
		let entries: fs.Dirent[];
		try {
			entries = fs.readdirSync(cur, { withFileTypes: true });
		} catch {
			return;
		}
		entries.sort((a, b) => a.name.localeCompare(b.name));
		for (const entry of entries) {
			if (out.length >= maxFiles) break;
			if (entry.isDirectory()) {
				if (SKIP_DIRS.has(entry.name)) continue;
				walk(path.join(cur, entry.name));
			} else if (entry.isFile() && TEXT_EXTS.has(path.extname(entry.name).toLowerCase())) {
				out.push(path.join(cur, entry.name));
			}
		}
	};
	walk(dir);
	return out;
}

export async function createTextStatsToolDefinition(
	projectRoot: string,
): Promise<PiCustomTool<TextStatsToolParams>> {
	const { Type } = await loadTypeBox();

	return {
		name: "text_stats",
		label: "字数与段长统计",
		description:
			"精确统计小说正文或章节文件的字数（参考番茄小说口径：汉字+英文单词+数字组+常规标点，排除空白行与空格，同时给出纯正文有效字数与对白占比）" +
			"以及自然段长统计（最短/最长极值、均长、方差、标准差，以及 ≤10 档、每档 ≥5 字的区间频率分布表）。" +
			"传入项目内文件路径、目录路径或直接传入 text 文本即可。",
		parameters: Type.Object({
			path: Type.Optional(Type.String({ description: "可选：项目内的章节文件或目录相对/绝对路径" })),
			text: Type.Optional(Type.String({ description: "可选：直接统计一段文本（与 path 二选一）" })),
			excludeHeadings: Type.Optional(
				Type.Boolean({ description: "可选：段长统计时是否跳过 Markdown 标题行（默认 true）" }),
			),
		}),
		async execute(_toolCallId, params) {
			const excludeHeadings = params.excludeHeadings !== false;

			if (typeof params.text === "string" && params.text.length > 0) {
				const report = analyzeTextStats(params.text, { excludeHeadings });
				return {
					content: [{ type: "text", text: formatTextStatsReport(report, "输入文本") }],
					details: report,
				};
			}

			if (!params.path) {
				return {
					content: [{ type: "text", text: "请提供项目内文件/目录路径 path，或直接传入 text 文本。" }],
					isError: true,
				};
			}

			const target = resolveToolPath(params.path, projectRoot);
			if (!target || !isPathInside(target, projectRoot)) {
				return {
					content: [{ type: "text", text: `越界访问：${params.path} 不在当前项目目录内。` }],
					isError: true,
				};
			}
			if (!fs.existsSync(target)) {
				return {
					content: [{ type: "text", text: `文件或目录不存在：${params.path}` }],
					isError: true,
				};
			}

			const stat = fs.statSync(target);
			const rel = path.relative(path.resolve(projectRoot), target).replace(/\\/g, "/") || ".";
			if (stat.isFile()) {
				const content = fs.readFileSync(target, "utf8");
				const report = analyzeTextStats(content, { excludeHeadings });
				return {
					content: [{ type: "text", text: formatTextStatsReport(report, rel) }],
					details: report,
				};
			}

			if (stat.isDirectory()) {
				const files = collectTextFiles(target);
				if (files.length === 0) {
					return {
						content: [{ type: "text", text: `目录 ${rel} 下未找到 .md / .txt 正文文件。` }],
					};
				}
				const combined = files.map((f) => fs.readFileSync(f, "utf8")).join("\n\n");
				const report = analyzeTextStats(combined, { excludeHeadings });
				return {
					content: [
						{
							type: "text",
							text: formatTextStatsReport(report, `${rel}（共 ${files.length} 个文件）`),
						},
					],
					details: { fileCount: files.length, ...report },
				};
			}

			return {
				content: [{ type: "text", text: `不支持的路径类型：${params.path}` }],
				isError: true,
			};
		},
	};
}
