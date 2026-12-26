import { loadPi, loadTypeBox } from "./pi-bridge.mjs";
import { composeSystemPrompt, listMainPrompts, resolveEffectiveBanWords, scanTextForBanWords } from "./prompts.mjs";
import { evaluateToolPermission, getActiveToolNamesForTier, resolveToolPath } from "./permissions.mjs";
import { getYoopPaths } from "./paths.mjs";

const SPINNER_FRAMES = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];

export function getSpinnerFrame(tick) {
	return SPINNER_FRAMES[Math.abs(tick) % SPINNER_FRAMES.length];
}

function makePreview(text, maxLines = 2, maxLineLen = 72) {
	if (!text) return "";
	const lines = text
		.replace(/\r/g, "")
		.split("\n")
		.map((l) => l.trim())
		.filter(Boolean);
	if (lines.length === 0) return "";
	return lines
		.slice(-maxLines)
		.map((l) => (l.length > maxLineLen ? `…${l.slice(-maxLineLen)}` : l))
		.join(" / ");
}

export class SubagentManager {
	constructor({ onChange } = {}) {
		/** @type {Array<object>} */
		this.records = [];
		this.counter = 0;
		this.onChange = typeof onChange === "function" ? onChange : () => {};
		this._timer = null;
		this._lastEmit = 0;
	}

	_emit(force = false) {
		const now = Date.now();
		if (!force && now - this._lastEmit < 80) return;
		this._lastEmit = now;
		this.onChange(this.getSnapshot());
	}

	_ensureTicker() {
		if (this._timer) return;
		this._timer = setInterval(() => {
			if (this.hasRunning()) {
				this._emit(true);
			} else {
				clearInterval(this._timer);
				this._timer = null;
			}
		}, 160);
		if (typeof this._timer.unref === "function") this._timer.unref();
	}

	hasRunning() {
		return this.records.some((r) => r.status === "running");
	}

	getSnapshot() {
		return this.records.map((r) => ({
			id: r.id,
			role: r.role,
			task: r.task,
			mainPrompt: r.mainPrompt,
			readOnly: r.readOnly,
			modelId: r.modelId,
			status: r.status,
			startedAt: r.startedAt,
			endedAt: r.endedAt,
			currentTool: r.currentTool,
			preview: r.preview,
			chars: r.output.length,
			output: r.output,
			error: r.error,
		}));
	}

	clearFinished() {
		this.records = this.records.filter((r) => r.status === "running");
		this._emit(true);
	}

	abortAll() {
		for (const r of this.records) {
			if (r.status === "running" && typeof r.abortFn === "function") {
				r.status = "aborted";
				r.endedAt = Date.now();
				r.currentTool = "";
				try {
					r.abortFn();
				} catch {
					// ignore
				}
			}
		}
		this._emit(true);
	}

	createRecord({ role, task, mainPrompt, readOnly, modelId }) {
		const id = `sub-${++this.counter}`;
		const record = {
			id,
			role: role || "写作子代理",
			task: task || "",
			mainPrompt: mainPrompt || "",
			readOnly: Boolean(readOnly),
			modelId: modelId || "",
			status: "running",
			startedAt: Date.now(),
			endedAt: null,
			currentTool: "启动中…",
			preview: "",
			output: "",
			error: "",
			abortFn: null,
		};
		this.records.push(record);
		if (this.records.length > 12) {
			// Drop oldest finished records to keep UI clean
			const dropIdx = this.records.findIndex((r) => r.status !== "running");
			if (dropIdx !== -1) this.records.splice(dropIdx, 1);
		}
		this._ensureTicker();
		this._emit(true);
		return record;
	}

	async runSubagent({
		role,
		task,
		mainPrompt,
		readOnly = true,
		project,
		getPromptState,
		getPermissionState,
		onConfirmWrite,
		modelRuntime,
		model,
		thinkingLevel,
		fingerprintStore,
		signal,
	}) {
		const pi = await loadPi();
		const paths = getYoopPaths();
		const ps = getPromptState();
		const effectiveMainPrompt = mainPrompt || ps.mainPromptId;
		const effectiveReadOnly = Boolean(readOnly);
		const parentPerm = getPermissionState();
		const effectivePerm = effectiveReadOnly
			? { tier: "readonly", autoAllowBash: false }
			: { tier: parentPerm.tier, autoAllowBash: parentPerm.autoAllowBash };

		const record = this.createRecord({
			role,
			task,
			mainPrompt: effectiveMainPrompt,
			readOnly: effectiveReadOnly,
			modelId: model ? model.id : "unknown",
		});

		const buildPrompt = () => {
			const base = composeSystemPrompt({
				mainPromptId: effectiveMainPrompt,
				moduleIds: ps.moduleIds,
				moduleOptions: ps.moduleOptions || {},
				defaultCotLanguage: ps.defaultCotLanguage || "zh-CN",
				themeText: ps.themeText,
				projectRoot: project.root,
			});
			return `${base}\n\n---\n\n当前你是主写作代理派出的子代理，角色为「${record.role}」。请专注完成下面交代的任务并直接返回清晰结果；${
				effectiveReadOnly ? "你当前为只读模式，不得尝试写入或修改文件。" : "修改文件时请遵守文件指纹与权限规则。"
			}`;
		};

		const subExtension = (extApi) => {
			extApi.on("before_agent_start", async () => ({ systemPrompt: buildPrompt() }));
			extApi.on("tool_call", async (event) => {
				const verdict = evaluateToolPermission({
					toolName: event.toolName,
					input: event.input,
					tier: effectivePerm.tier,
					projectRoot: project.root,
					autoAllowBash: effectivePerm.autoAllowBash,
				});
				if (verdict.action === "block") {
					return { block: true, reason: verdict.reason };
				}
				const toolName = String(event.toolName || "").toLowerCase();
				if (toolName === "write" || toolName === "edit") {
					const target = resolveToolPath(event.input?.path, project.root);
					if (target && fingerprintStore) {
						const fpCheck = fingerprintStore.checkBeforeMutation(target, toolName);
						if (!fpCheck.ok) {
							return { block: true, reason: fpCheck.reason };
						}
					}
					const banEff = resolveEffectiveBanWords(ps.moduleIds, ps.moduleOptions);
					if (banEff.isEnabled && banEff.onWriteAction === "reject") {
						const payloadText = toolName === "write" ? event.input?.content : event.input?.newText;
						const hits = scanTextForBanWords(payloadText, ps.moduleIds, ps.moduleOptions);
						if (hits.length > 0) {
							return {
								block: true,
								reason: `命中禁词，已打回重写：${hits.join("、")}。`,
							};
						}
					}
				}
				if (verdict.action === "confirm") {
					const approved = await onConfirmWrite({
						toolName: event.toolName,
						input: event.input,
						summary: `[子代理·${record.role}] ${verdict.summary}`,
						target: verdict.target,
					});
					if (!approved) {
						return { block: true, reason: `作者拒绝了子代理「${record.role}」对 ${verdict.target} 的修改。` };
					}
				}
				return undefined;
			});
			extApi.on("tool_result", async (event) => {
				if (event.isError || !fingerprintStore) return undefined;
				const toolName = String(event.toolName || "").toLowerCase();
				const target = resolveToolPath(event.input?.path, project.root);
				if (!target) return undefined;
				if (toolName === "read") {
					const entry = fingerprintStore.recordFromDisk(target);
					if (entry && Array.isArray(event.content)) {
						return {
							content: [...event.content, { type: "text", text: `\n[文件指纹: ${entry.tag} · ${entry.lines} 行]` }],
						};
					}
				} else if (toolName === "write" || toolName === "edit") {
					const entry = fingerprintStore.recordFromDisk(target);
					const banEff = resolveEffectiveBanWords(ps.moduleIds, ps.moduleOptions);
					const extra = [];
					if (entry) extra.push(`[文件指纹已更新: ${entry.tag}]`);
					if (banEff.isEnabled && banEff.onWriteAction === "warn") {
						const payloadText = toolName === "write" ? event.input?.content : event.input?.newText;
						const hits = scanTextForBanWords(payloadText, ps.moduleIds, ps.moduleOptions);
						if (hits.length > 0) extra.push(`[禁词提醒: 命中 ${hits.join("、")}]`);
					}
					if (extra.length > 0 && Array.isArray(event.content)) {
						return {
							content: [...event.content, { type: "text", text: `\n${extra.join("\n")}` }],
						};
					}
				}
				return undefined;
			});
		};

		let session = null;
		const onAbortSignal = () => {
			if (record.status === "running") {
				record.status = "aborted";
				record.endedAt = Date.now();
				record.currentTool = "";
				this._emit(true);
				if (session) void session.abort();
			}
		};
		if (signal) {
			signal.addEventListener("abort", onAbortSignal, { once: true });
		}

		try {
			const loader = new pi.DefaultResourceLoader({
				cwd: project.root,
				agentDir: paths.agentDir,
				noExtensions: true,
				noSkills: true,
				noPromptTemplates: true,
				noThemes: true,
				extensionFactories: [subExtension],
				systemPromptOverride: () => buildPrompt(),
				appendSystemPromptOverride: () => [],
			});
			await loader.reload();

			const settingsManager = pi.SettingsManager.inMemory({
				compaction: { enabled: true },
				retry: { enabled: true, maxRetries: 1 },
			});

			const allowedTools = getActiveToolNamesForTier(effectivePerm.tier, effectivePerm.autoAllowBash);
			const res = await pi.createAgentSession({
				cwd: project.root,
				agentDir: paths.agentDir,
				modelRuntime,
				model,
				thinkingLevel: thinkingLevel || "medium",
				resourceLoader: loader,
				tools: allowedTools,
				sessionManager: pi.SessionManager.inMemory(project.root),
				settingsManager,
			});
			session = res.session;
			record.abortFn = () => void session.abort();

			session.subscribe((event) => {
				if (event.type === "message_update" && event.assistantMessageEvent?.type === "text_delta") {
					record.output += event.assistantMessageEvent.delta;
					record.preview = makePreview(record.output);
					this._emit(false);
				} else if (event.type === "tool_execution_start") {
					const target = event.args?.path || event.args?.command || "";
					record.currentTool = `${event.toolName}${target ? ` ${String(target).slice(0, 32)}` : ""}`;
					this._emit(true);
				} else if (event.type === "tool_execution_end") {
					record.currentTool = "";
					this._emit(true);
				}
			});

			record.currentTool = "思考中…";
			this._emit(true);

			await session.prompt(task);

			if (record.status === "running") {
				record.status = "done";
				record.endedAt = Date.now();
				record.currentTool = "";
				if (!record.output) {
					record.output = session.getLastAssistantText() || "";
					record.preview = makePreview(record.output);
				}
				this._emit(true);
			}
			return record;
		} catch (err) {
			if (record.status === "running") {
				record.status = "error";
				record.error = err?.message || String(err);
				record.endedAt = Date.now();
				record.currentTool = "";
				this._emit(true);
			}
			return record;
		} finally {
			if (signal) signal.removeEventListener("abort", onAbortSignal);
			record.abortFn = null;
			if (session) {
				try {
					session.dispose();
				} catch {
					// ignore
				}
			}
		}
	}
}

export async function createSubagentToolDefinition({
	subagentManager,
	project,
	getPromptState,
	getPermissionState,
	onConfirmWrite,
	modelRuntime,
	getModel,
	getThinkingLevel,
	fingerprintStore,
}) {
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
			const record = await subagentManager.runSubagent({
				role: params.role,
				task: params.task,
				mainPrompt: params.mainPrompt,
				readOnly: params.readOnly !== false,
				project,
				getPromptState,
				getPermissionState,
				onConfirmWrite,
				modelRuntime,
				model: getModel(),
				thinkingLevel: getThinkingLevel(),
				fingerprintStore,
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
			const secs = ((record.endedAt - record.startedAt) / 1000).toFixed(1);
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
