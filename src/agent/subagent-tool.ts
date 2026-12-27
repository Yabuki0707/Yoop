import { loadTypeBox, type PiCustomTool, type PiModelRuntime } from "./pi-bridge.js";
import { listMainPrompts } from "../core/prompts.js";
import { validateAndFormatSubagentFiles } from "../core/subagent-brief.js";
import type { CheckpointStore } from "../core/checkpoints.js";
import type { FileFingerprintStore } from "../core/fingerprint.js";
import type { LoadedProject, ModelRef, PermissionState, PromptState, ThinkingLevel } from "../core/types.js";
import type { SubagentManager } from "./subagents.js";
import type { ConfirmWriteRequest } from "./tool-guard.js";

export interface SubagentToolParams {
	role: string;
	task: string;
	files?: string[];
	model?: string;
	mainPrompt?: string;
	readOnly?: boolean;
}

export interface CreateSubagentToolOptions {
	subagentManager: SubagentManager;
	project: LoadedProject;
	getPromptState: () => PromptState;
	getPermissionState: () => PermissionState;
	onConfirmWrite: (req: ConfirmWriteRequest) => Promise<boolean>;
	modelRuntime: PiModelRuntime;
	getModel: () => ModelRef | undefined;
	resolveModel?: ((requestedModel?: string) => { model: ModelRef | undefined; warning?: string | undefined }) | undefined;
	getThinkingLevel: () => ThinkingLevel;
	fingerprintStore: FileFingerprintStore;
	checkpointStore?: CheckpointStore | undefined;
}

export async function createSubagentToolDefinition(
	opts: CreateSubagentToolOptions,
): Promise<PiCustomTool<SubagentToolParams>> {
	const { Type } = await loadTypeBox();
	const promptChoices = listMainPrompts().map((p) => `${p.id}（${p.label}）`).join(" / ");

	return {
		name: "subagent",
		label: "子代理",
		description:
			"派生一个独立的写作子代理并行或分工处理任务（如大纲推演、考据、多版试写、对白润色、局部校对）。" +
			"支持通过 files 指定必读项目文件清单（避免子代理自行翻找），并支持通过 model 指定子代理模型。" +
			"默认只读（安全返回结果给你整合）；共享文件指纹库防止覆盖外部改动。",
		parameters: Type.Object({
			role: Type.String({ description: "子代理角色名（如：试写A-冷硬、试写B-张力、大纲师、考据员）" }),
			task: Type.String({ description: "交给子代理的具体任务说明（应自包含必要上下文与写作要求）" }),
			files: Type.Optional(
				Type.Array(Type.String(), {
					description: "可选：指定子代理必须读取的项目内相对路径清单；传入后禁止子代理自行搜索其他文件",
					maxItems: 30,
				}),
			),
			model: Type.Optional(
				Type.String({ description: "可选：指定子代理模型（provider/id 或 id），不填则走默认子代理模型" }),
			),
			mainPrompt: Type.Optional(
				Type.String({ description: `可选：覆盖主系统提示词，可选值：${promptChoices}` }),
			),
			readOnly: Type.Optional(
				Type.Boolean({ description: "可选：是否只读模式（默认 true；false 时继承主会话权限档位）" }),
			),
		}),
		async execute(_toolCallId, params, signal) {
			const filesCheck = validateAndFormatSubagentFiles(params.files, opts.project.root);
			if (!filesCheck.ok) {
				return {
					content: [{ type: "text", text: filesCheck.reason }],
					isError: true,
				};
			}

			const fullTask = filesCheck.section ? `${filesCheck.section}\n\n---\n\n${params.task}` : params.task;
			const resolved = opts.resolveModel ? opts.resolveModel(params.model) : { model: opts.getModel() };

			const record = await opts.subagentManager.runSubagent({
				role: params.role,
				task: fullTask,
				mainPrompt: params.mainPrompt,
				readOnly: params.readOnly !== false,
				project: opts.project,
				getPromptState: opts.getPromptState,
				getPermissionState: opts.getPermissionState,
				onConfirmWrite: opts.onConfirmWrite,
				modelRuntime: opts.modelRuntime,
				model: resolved.model,
				thinkingLevel: opts.getThinkingLevel(),
				fingerprintStore: opts.fingerprintStore,
				checkpointStore: opts.checkpointStore,
				signal,
			});

			if (record.status === "error") {
				return {
					content: [{ type: "text", text: `子代理「${record.role}」（${record.id}）执行失败：${record.error}` }],
					isError: true,
				};
			}
			if (record.status === "aborted") {
				return {
					content: [{ type: "text", text: `子代理「${record.role}」（${record.id}）已被中断。` }],
					isError: true,
				};
			}
			const secs = (((record.endedAt ?? Date.now()) - record.startedAt) / 1000).toFixed(1);
			const warnPrefix = resolved.warning ? `⚠ ${resolved.warning}\n\n` : "";
			return {
				content: [
					{
						type: "text",
						text: `${warnPrefix}[子代理完成 · ${record.role} (${record.id} · ${record.modelId}) · ${secs}s]\n\n${record.output || "（无文本输出）"}`,
					},
				],
			};
		},
	};
}
