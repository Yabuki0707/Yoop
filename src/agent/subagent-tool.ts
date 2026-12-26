import { loadTypeBox, type PiCustomTool, type PiModelRuntime } from "./pi-bridge.js";
import { listMainPrompts } from "../core/prompts.js";
import type { FileFingerprintStore } from "../core/fingerprint.js";
import type { LoadedProject, ModelRef, PermissionState, PromptState, ThinkingLevel } from "../core/types.js";
import type { SubagentManager } from "./subagents.js";
import type { ConfirmWriteRequest } from "./tool-guard.js";

export interface SubagentToolParams {
	role: string;
	task: string;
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
	getThinkingLevel: () => ThinkingLevel;
	fingerprintStore: FileFingerprintStore;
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
			"派生一个独立的写作子代理并行或分工处理任务（如大纲推演、考据、对白试写、风格改写、局部校对）。" +
			"子代理会在终端面板中实时可视化显示运行状态、工具调用和输出预览。" +
			"默认只读（安全返回结果给你整合）；共享文件指纹库防止覆盖外部改动。",
		parameters: Type.Object({
			role: Type.String({ description: "子代理角色名（如：大纲师、考据员、对白润色、试写）" }),
			task: Type.String({ description: "交给子代理的具体任务说明（应自包含必要上下文）" }),
			mainPrompt: Type.Optional(
				Type.String({ description: `可选：覆盖主系统提示词，可选值：${promptChoices}` }),
			),
			readOnly: Type.Optional(
				Type.Boolean({ description: "可选：是否只读模式（默认 true；false 时继承主会话权限档位）" }),
			),
		}),
		async execute(_toolCallId, params, signal) {
			const record = await opts.subagentManager.runSubagent({
				role: params.role,
				task: params.task,
				mainPrompt: params.mainPrompt,
				readOnly: params.readOnly !== false,
				project: opts.project,
				getPromptState: opts.getPromptState,
				getPermissionState: opts.getPermissionState,
				onConfirmWrite: opts.onConfirmWrite,
				modelRuntime: opts.modelRuntime,
				model: opts.getModel(),
				thinkingLevel: opts.getThinkingLevel(),
				fingerprintStore: opts.fingerprintStore,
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
			return {
				content: [
					{
						type: "text",
						text: `[子代理完成 · ${record.role} (${record.id}) · ${secs}s]\n\n${record.output || "（无文本输出）"}`,
					},
				],
			};
		},
	};
}
