import type { ModelRef, ThinkingLevel } from "../core/types.js";

export type * from "./pi-tui-types.js";

export interface PiContentPart {
	type: string;
	text?: string | undefined;
	thinking?: string | undefined;
	thinkingSignature?: string | undefined;
	redacted?: boolean | undefined;
	[key: string]: unknown;
}

export interface PiSessionEntry {
	id: string;
	parentId?: string | null | undefined;
	type: string;
	message?: PiAgentMessage | undefined;
	customType?: string | undefined;
	data?: unknown;
	firstKeptEntryId?: string | null | undefined;
}

export interface PiSessionProjection {
	entries?: readonly unknown[] | undefined;
	messages: unknown[];
	thinkingLevel?: string | undefined;
	model?: { provider: string; modelId: string } | null | undefined;
}

export interface PiSessionHeader {
	type?: string | undefined;
	version?: number | undefined;
	id?: string | undefined;
	timestamp?: string | undefined;
	cwd?: string | undefined;
	parentSession?: string | undefined;
}

export interface PiSessionManager {
	getBranch(fromId?: string): PiSessionEntry[];
	getLeafId?(): string | null;
	getSessionId?(): string;
	getSessionFile?(): string | undefined;
	getHeader?(): PiSessionHeader | null;
	appendContextEdit(targetId: string, replacement: { content: string | PiContentPart[] } | null): string;
	appendCustomEntry(customType: string, data?: unknown): string;
	buildSessionProjection(): PiSessionProjection;
}

export interface PiAgentMessage {
	role?: string | undefined;
	content?: string | readonly PiContentPart[] | undefined;
	stopReason?: string | undefined;
	errorMessage?: string | undefined;
}

export interface PiContextUsage {
	tokens: number | null;
	contextWindow: number;
	percent: number | null;
}

export interface PiSessionInfo {
	path: string;
	id: string;
	cwd: string;
	name?: string | undefined;
	parentSessionPath?: string | undefined;
	created: Date;
	modified: Date;
	messageCount: number;
	firstMessage: string;
	allMessagesText: string;
}

export interface PiForkableUserMessage {
	entryId: string;
	text: string;
}

export interface PiNavigateTreeOptions {
	summarize?: boolean | undefined;
	customInstructions?: string | undefined;
	replaceInstructions?: boolean | undefined;
	label?: string | undefined;
}

export interface PiNavigateTreeResult {
	editorText?: string | undefined;
	cancelled: boolean;
	aborted?: boolean | undefined;
}

export interface PiCompactionResult {
	summary: string;
	firstKeptEntryId: string;
	tokensBefore: number;
}

export interface PiToolResult {
	content?: PiContentPart[] | undefined;
	isError?: boolean | undefined;
}

export interface PiToolCallEvent {
	toolName: string;
	input?: Record<string, unknown> | undefined;
}

export interface PiToolResultEvent {
	toolName: string;
	input?: Record<string, unknown> | undefined;
	isError?: boolean | undefined;
	content?: PiContentPart[] | undefined;
}

export interface PiExtensionApi {
	on(event: "before_agent_start", handler: () => Promise<{ systemPrompt: string }>): void;
	on(
		event: "tool_call",
		handler: (event: PiToolCallEvent) => Promise<{ block: true; reason: string } | undefined>,
	): void;
	on(
		event: "tool_result",
		handler: (event: PiToolResultEvent) => Promise<{ content: PiContentPart[] } | undefined>,
	): void;
}

export type PiExtensionFactory = (extApi: PiExtensionApi) => void;

export interface PiCompletionMessage {
	role?: string | undefined;
	stopReason?: string | undefined;
	errorMessage?: string | undefined;
	content?: string | readonly PiContentPart[] | undefined;
}

export interface PiModelRuntime {
	getAvailable(): Promise<ModelRef[]>;
	completeSimple?(
		model: ModelRef,
		context: {
			systemPrompt?: string | undefined;
			messages: Array<{ role: "user"; content: Array<{ type: "text"; text: string }>; timestamp?: number | undefined }>;
		},
		options?: {
			temperature?: number | undefined;
			maxTokens?: number | undefined;
			signal?: AbortSignal | undefined;
		},
	): Promise<PiCompletionMessage>;
	setRuntimeApiKey?(providerId: string, apiKey: string): Promise<void>;
	removeRuntimeApiKey?(providerId: string): Promise<void>;
	registerProvider?(providerId: string, config: unknown): void;
	unregisterProvider?(providerId: string): void;
	refresh?(): Promise<unknown>;
}

export interface PiSessionEvent {
	type: string;
	toolCallId?: string | undefined;
	toolName?: string | undefined;
	args?: Record<string, unknown> | undefined;
	isError?: boolean | undefined;
	result?: PiToolResult | string | undefined;
	message?: {
		role?: string | undefined;
		stopReason?: string | undefined;
		errorMessage?: string | undefined;
	} | undefined;
	assistantMessageEvent?: { type?: string | undefined; delta?: string | undefined } | undefined;
	attempt?: number | undefined;
	maxAttempts?: number | undefined;
	delayMs?: number | undefined;
	errorMessage?: string | undefined;
	success?: boolean | undefined;
	finalError?: string | undefined;
	reason?: string | undefined;
	willRetry?: boolean | undefined;
	aborted?: boolean | undefined;
}

export interface PiAgentLike {
	state?: {
		messages?: ReadonlyArray<{ role?: string | undefined; stopReason?: string | undefined }> | undefined;
	} | undefined;
	replaceMessages?(messages: unknown[]): void;
	continue?(): Promise<void>;
}

export interface PiAgentSession {
	model?: ModelRef | undefined;
	thinkingLevel?: ThinkingLevel | undefined;
	agent?: PiAgentLike | undefined;
	sessionManager?: PiSessionManager | undefined;
	messages?: readonly PiAgentMessage[] | undefined;
	sessionFile?: string | undefined;
	subscribe(listener: (event: PiSessionEvent) => void): void;
	prompt(text: string): Promise<void>;
	abort(): Promise<void> | void;
	abortRetry?(): void;
	dispose(): void;
	setModel(model: ModelRef): Promise<void>;
	setThinkingLevel(level: ThinkingLevel): void;
	setActiveToolsByName(names: string[]): void;
	getLastAssistantText(): string;
	getContextUsage?(): PiContextUsage | undefined;
	compact?(customInstructions?: string): Promise<PiCompactionResult>;
	getUserMessagesForForking?(): PiForkableUserMessage[];
	navigateTree?(targetId: string, options?: PiNavigateTreeOptions): Promise<PiNavigateTreeResult>;
}

export interface PiCustomTool<TParams = Record<string, unknown>> {
	name: string;
	label: string;
	description: string;
	promptSnippet?: string | undefined;
	promptGuidelines?: string[] | undefined;
	parameters: unknown;
	execute(
		toolCallId: string,
		params: TParams,
		signal?: AbortSignal,
	): Promise<{
		content: Array<{ type: "text"; text: string }>;
		details?: unknown;
		isError?: boolean | undefined;
	}>;
}

export interface PiResourceLoader {
	reload(): Promise<void>;
}

export interface PiSdkModule {
	ModelRuntime: {
		create(options: { authPath: string; modelsPath: string }): Promise<PiModelRuntime>;
	};
	DefaultResourceLoader: new (options: {
		cwd: string;
		agentDir: string;
		noExtensions: boolean;
		noSkills: boolean;
		noPromptTemplates: boolean;
		noThemes: boolean;
		extensionFactories: PiExtensionFactory[];
		systemPromptOverride: () => string;
		appendSystemPromptOverride: () => string[];
	}) => PiResourceLoader;
	SettingsManager: {
		inMemory(settings: Record<string, unknown>): unknown;
	};
	SessionManager: {
		create(cwd: string, sessionDir: string): unknown;
		open(sessionFile: string, sessionDir?: string): unknown;
		list(cwd: string, sessionDir?: string): Promise<PiSessionInfo[]>;
		inMemory(cwd: string): unknown;
	};
	createAgentSession(options: {
		cwd: string;
		agentDir: string;
		modelRuntime: PiModelRuntime;
		model: ModelRef | undefined;
		thinkingLevel: ThinkingLevel;
		resourceLoader: PiResourceLoader;
		tools: string[];
		customTools?: Array<PiCustomTool<never>> | undefined;
		sessionManager: unknown;
		settingsManager: unknown;
	}): Promise<{ session: PiAgentSession }>;
}
