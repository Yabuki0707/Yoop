import { loadPi, type PiAgentSession, type PiCustomTool, type PiModelRuntime } from "./pi-bridge.js";
import { composeSystemPrompt } from "../core/prompts.js";
import { getActiveToolNamesForTier } from "../core/permissions.js";
import { getYoopPaths } from "../core/paths.js";
import type { CheckpointStore } from "../core/checkpoints.js";
import type { FileFingerprintStore } from "../core/fingerprint.js";
import { createTextStatsToolDefinition } from "./text-stats-tool.js";
import { createYoopToolGuardExtension, type ConfirmWriteRequest } from "./tool-guard.js";
import type {
	LoadedProject,
	ModelRef,
	PermissionState,
	PromptState,
	SubagentRecordSnapshot,
	SubagentStatus,
	ThinkingLevel,
} from "../core/types.js";

const SPINNER_FRAMES = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"] as const;

export function getSpinnerFrame(tick: number): string {
	return SPINNER_FRAMES[Math.abs(tick) % SPINNER_FRAMES.length] ?? "⠋";
}

function makePreview(text: string, maxLines = 2, maxLineLen = 72): string {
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

export interface InternalSubagentRecord {
	id: string;
	role: string;
	task: string;
	mainPrompt: string;
	readOnly: boolean;
	modelId: string;
	status: SubagentStatus;
	startedAt: number;
	endedAt: number | null;
	currentTool: string;
	preview: string;
	output: string;
	error: string;
	abortFn: (() => void) | null;
}

export interface CreateRecordInput {
	role?: string | undefined;
	task?: string | undefined;
	mainPrompt?: string | undefined;
	readOnly?: boolean | undefined;
	modelId?: string | undefined;
}

export interface RunSubagentOptions {
	role: string;
	task: string;
	mainPrompt?: string | undefined;
	readOnly?: boolean | undefined;
	project: LoadedProject;
	getPromptState: () => PromptState;
	getPermissionState: () => PermissionState;
	onConfirmWrite: (req: ConfirmWriteRequest) => Promise<boolean>;
	modelRuntime: PiModelRuntime;
	model: ModelRef | undefined;
	thinkingLevel: ThinkingLevel;
	fingerprintStore: FileFingerprintStore;
	checkpointStore?: CheckpointStore | undefined;
	signal?: AbortSignal | undefined;
}

export class SubagentManager {
	private records: InternalSubagentRecord[] = [];
	private counter = 0;
	private readonly onChange: (records: SubagentRecordSnapshot[]) => void;
	private timer: ReturnType<typeof setInterval> | null = null;
	private lastEmit = 0;

	constructor(options: { onChange?: (records: SubagentRecordSnapshot[]) => void } = {}) {
		this.onChange = options.onChange ?? (() => {});
	}

	private emit(force = false): void {
		const now = Date.now();
		if (!force && now - this.lastEmit < 80) return;
		this.lastEmit = now;
		this.onChange(this.getSnapshot());
	}

	private ensureTicker(): void {
		if (this.timer) return;
		this.timer = setInterval(() => {
			if (this.hasRunning()) {
				this.emit(true);
			} else if (this.timer) {
				clearInterval(this.timer);
				this.timer = null;
			}
		}, 160);
		if (typeof this.timer.unref === "function") this.timer.unref();
	}

	hasRunning(): boolean {
		return this.records.some((r) => r.status === "running");
	}

	getSnapshot(): SubagentRecordSnapshot[] {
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

	clearFinished(): void {
		this.records = this.records.filter((r) => r.status === "running");
		this.emit(true);
	}

	abortAll(): void {
		for (const r of this.records) {
			if (r.status === "running" && r.abortFn) {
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
		this.emit(true);
	}

	createRecord(input: CreateRecordInput): InternalSubagentRecord {
		const id = `sub-${++this.counter}`;
		const record: InternalSubagentRecord = {
			id,
			role: input.role || "写作子代理",
			task: input.task || "",
			mainPrompt: input.mainPrompt || "",
			readOnly: Boolean(input.readOnly),
			modelId: input.modelId || "",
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
			const dropIdx = this.records.findIndex((r) => r.status !== "running");
			if (dropIdx !== -1) this.records.splice(dropIdx, 1);
		}
		this.ensureTicker();
		this.emit(true);
		return record;
	}

	async runSubagent(opts: RunSubagentOptions): Promise<InternalSubagentRecord> {
		const pi = await loadPi();
		const paths = getYoopPaths();
		const ps = opts.getPromptState();
		const effectiveMainPrompt = opts.mainPrompt || ps.mainPromptId;
		const effectiveReadOnly = opts.readOnly ?? true;
		const parentPerm = opts.getPermissionState();
		const effectivePerm: PermissionState = effectiveReadOnly
			? { tier: "readonly" }
			: { tier: parentPerm.tier };

		const record = this.createRecord({
			role: opts.role,
			task: opts.task,
			mainPrompt: effectiveMainPrompt,
			readOnly: effectiveReadOnly,
			modelId: opts.model ? opts.model.id : "unknown",
		});

		const buildPrompt = (): string => {
			const base = composeSystemPrompt({
				mainPromptId: effectiveMainPrompt,
				moduleIds: ps.moduleIds,
				moduleOptions: ps.moduleOptions,
				defaultCotLanguage: ps.defaultCotLanguage,
				themeText: ps.themeText,
				projectRoot: opts.project.root,
				identityArmorBreak: ps.identityArmorBreak,
				isSubagent: true,
				disabledSkills: ps.disabledSkills,
			});
			const modeLine = effectiveReadOnly
				? "你当前为只读模式，不得尝试写入或修改文件。"
				: "修改文件时请遵守文件指纹与权限规则。";
			return `${base}\n\n---\n\n当前你是主写作代理派出的子代理，角色为「${record.role}」。请专注完成下面交代的任务并直接返回清晰结果；${modeLine}`;
		};

		const subExtension = createYoopToolGuardExtension({
			projectRoot: opts.project.root,
			buildSystemPrompt: buildPrompt,
			getPermissionState: () => effectivePerm,
			getPromptState: opts.getPromptState,
			fingerprintStore: opts.fingerprintStore,
			checkpointStore: opts.checkpointStore,
			onConfirmWrite: opts.onConfirmWrite,
			confirmPrefix: `[子代理·${record.role}] `,
			rejectReasonBuilder: (target) => `作者拒绝了子代理「${record.role}」的操作（${target}）。`,
		});

		let session: PiAgentSession | null = null;
		const onAbortSignal = (): void => {
			if (record.status === "running") {
				record.status = "aborted";
				record.endedAt = Date.now();
				record.currentTool = "";
				this.emit(true);
				if (session) void session.abort();
			}
		};
		if (opts.signal) {
			opts.signal.addEventListener("abort", onAbortSignal, { once: true });
		}

		try {
			const loader = new pi.DefaultResourceLoader({
				cwd: opts.project.root,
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

			const allowedTools = getActiveToolNamesForTier(effectivePerm.tier).filter(
				(name) => name !== "subagent" && name !== "send_message",
			);
			const statsTool = await createTextStatsToolDefinition(opts.project.root);
			const res = await pi.createAgentSession({
				cwd: opts.project.root,
				agentDir: paths.agentDir,
				modelRuntime: opts.modelRuntime,
				model: opts.model,
				thinkingLevel: opts.thinkingLevel,
				resourceLoader: loader,
				tools: allowedTools,
				customTools: [statsTool as PiCustomTool<never>],
				sessionManager: pi.SessionManager.inMemory(opts.project.root),
				settingsManager,
			});
			session = res.session;
			record.abortFn = () => {
				if (session) void session.abort();
			};

			session.subscribe((event) => {
				if (event.type === "message_update" && event.assistantMessageEvent?.type === "text_delta") {
					record.output += event.assistantMessageEvent.delta ?? "";
					record.preview = makePreview(record.output);
					this.emit(false);
				} else if (event.type === "tool_execution_start") {
					const target = event.args?.path ?? event.args?.command ?? "";
					const targetStr = target ? ` ${String(target).slice(0, 32)}` : "";
					record.currentTool = `${event.toolName ?? ""}${targetStr}`;
					this.emit(true);
				} else if (event.type === "tool_execution_end") {
					record.currentTool = "";
					this.emit(true);
				}
			});

			record.currentTool = "思考中…";
			this.emit(true);

			await session.prompt(opts.task);

			if (record.status === "running") {
				record.status = "done";
				record.endedAt = Date.now();
				record.currentTool = "";
				if (!record.output) {
					record.output = session.getLastAssistantText() || "";
					record.preview = makePreview(record.output);
				}
				this.emit(true);
			}
			return record;
		} catch (err) {
			if (record.status === "running") {
				record.status = "error";
				record.error = err instanceof Error ? err.message : String(err);
				record.endedAt = Date.now();
				record.currentTool = "";
				this.emit(true);
			}
			return record;
		} finally {
			if (opts.signal) opts.signal.removeEventListener("abort", onAbortSignal);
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
