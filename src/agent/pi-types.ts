import type { ModelRef, ThinkingLevel } from "../core/types.js";

export interface PiContentPart {
	type: string;
	text?: string | undefined;
	[key: string]: unknown;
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

export interface PiModelRuntime {
	getAvailable(): Promise<ModelRef[]>;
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
	subscribe(listener: (event: PiSessionEvent) => void): void;
	prompt(text: string): Promise<void>;
	abort(): Promise<void> | void;
	abortRetry?(): void;
	dispose(): void;
	setModel(model: ModelRef): Promise<void>;
	setThinkingLevel(level: ThinkingLevel): void;
	setActiveToolsByName(names: string[]): void;
	getLastAssistantText(): string;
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

export interface PiComponent {
	invalidate(): void;
	render(width: number): string[];
}

export interface PiContainer extends PiComponent {
	addChild(child: PiComponent): void;
	clear(): void;
}

export interface PiBox extends PiContainer {
	setBgFn(bgFn: (s: string) => string): void;
}

export interface PiMarkdown extends PiComponent {
	setText(text: string): void;
}

export interface PiInput extends PiComponent {
	focused?: boolean | undefined;
	onSubmit?: ((value: string) => void) | undefined;
	onEscape?: (() => void) | undefined;
	getValue(): string;
	setValue(value: string): void;
	handleInput(data: string): void;
}

export interface PiEditor extends PiComponent {
	onSubmit?: ((text: string) => void) | undefined;
	getText(): string;
	setText(text: string): void;
	addToHistory(text: string): void;
	setAutocompleteProvider(provider: unknown): void;
}

export interface PiSelectItem<T = string> {
	value: T;
	label: string;
	description?: string | undefined;
}

export interface PiSelectList extends PiComponent {
	onSelect?: ((item: PiSelectItem<string>) => void) | undefined;
	onCancel?: (() => void) | undefined;
	setSelectedIndex(index: number): void;
	setFilter(filter: string): void;
	getSelectedItem(): PiSelectItem<string> | null | undefined;
	handleInput(data: string): void;
}

export interface PiSelectListTheme {
	selectedPrefix: (t: string) => string;
	selectedText: (t: string) => string;
	description: (t: string) => string;
	scrollInfo: (t: string) => string;
	noMatch: (t: string) => string;
}

export interface PiEditorTheme {
	borderColor: (s: string) => string;
	selectList: PiSelectListTheme;
}

export interface PiMarkdownTheme {
	heading: (t: string) => string;
	link: (t: string) => string;
	linkUrl: (t: string) => string;
	code: (t: string) => string;
	codeBlock: (t: string) => string;
	codeBlockBorder: (t: string) => string;
	quote: (t: string) => string;
	quoteBorder: (t: string) => string;
	hr: (t: string) => string;
	listBullet: (t: string) => string;
	bold: (t: string) => string;
	italic: (t: string) => string;
	strikethrough: (t: string) => string;
	underline: (t: string) => string;
}

export interface PiOverlayHandle {
	hide(): void;
}

export interface PiTerminal {
	rows?: number | undefined;
	columns?: number | undefined;
	stop?(): void;
}

export interface PiTuiAltScreen {
	setLayoutRoot(root: PiComponent): void;
	addInputListener(
		listener: (data: string) => { consume: boolean } | undefined,
	): () => void;
	setFocus(component: PiComponent | null): void;
	start(): void;
	stop(): void;
	requestRender(force?: boolean): void;
	showOverlay(
		component: PiComponent,
		options: {
			anchor: string;
			width?: string | number | undefined;
			minWidth?: number | undefined;
			maxHeight?: string | number | undefined;
			margin?: number | undefined;
		},
	): PiOverlayHandle;
}

export interface PiMouseEvent {
	type: string;
	button: string;
}

export interface PiKeyHelpers {
	ctrl(key: string): string;
	up: string;
	down: string;
	enter: string;
	escape: string;
	pageDown: string;
	pageUp: string;
}

export interface PiTuiModule {
	ProcessTerminal: new () => PiTerminal;
	TuiAltScreen: new (
		terminal: PiTerminal,
		altScreen: boolean,
		options: undefined,
		extra: {
			mouse: boolean;
			wheelScrollLines: string;
			copyOnSelect: boolean;
			scrollToEndIndicator: () => string;
		},
	) => PiTuiAltScreen;
	Container: new () => PiContainer;
	Box: new (paddingX: number, paddingY: number, bgFn: (s: string) => string) => PiBox;
	Text: new (text: string, paddingX: number, paddingY: number) => PiComponent;
	Spacer: new (lines: number) => PiComponent;
	Markdown: new (
		text: string,
		paddingX: number,
		paddingY: number,
		theme: PiMarkdownTheme,
		options?: { color?: (s: string) => string; bgColor?: (s: string) => string },
	) => PiMarkdown;
	Input: new (options?: { prompt?: string; placeholderStyle?: (s: string) => string }) => PiInput;
	Editor: new (
		tui: PiTuiAltScreen,
		theme: PiEditorTheme,
		options: { paddingX: number; autocompleteMaxVisible?: number },
	) => PiEditor;
	SelectList: new (
		items: Array<PiSelectItem<string>>,
		maxVisible: number,
		theme: PiSelectListTheme,
	) => PiSelectList;
	ScrollView: new (
		child: PiComponent,
		options: {
			follow: string;
			primary: boolean;
			overscroll: string;
			scrollbar: string;
			scrollbarTrackStyle: (t: string) => string;
			scrollbarThumbStyle: (t: string) => string;
		},
	) => PiComponent;
	VStack: new (
		children: Array<{
			component: PiComponent;
			basis?: number | string | undefined;
			grow?: number | undefined;
			shrink?: number | undefined;
			minSize?: number | undefined;
		}>,
	) => PiComponent;
	MouseRegion: new (
		child: PiComponent,
		handler: (ev: PiMouseEvent) => { handled: boolean } | undefined,
	) => PiComponent;
	CombinedAutocompleteProvider: new (
		commands: Array<{ name: string; description: string }>,
		cwd: string,
	) => unknown;
	CURSOR_MARKER: string;
	matchesKey(data: string, key: string): boolean;
	Key: PiKeyHelpers;
	visibleWidth(text: string): number;
	truncateToWidth(text: string, width: number, ellipsis: string): string;
}

export interface PiTypeBoxModule {
	Type: {
		Object(props: Record<string, unknown>): unknown;
		Array(item: unknown, options?: { minItems?: number; maxItems?: number }): unknown;
		String(options?: { description?: string; maxLength?: number }): unknown;
		Boolean(options?: { description?: string }): unknown;
		Optional(schema: unknown): unknown;
	};
}
