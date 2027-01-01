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
	description?: string;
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

export type PiOverlayAnchor =
	| "center"
	| "top-left"
	| "top-right"
	| "bottom-left"
	| "bottom-right"
	| "top-center"
	| "bottom-center"
	| "left-center"
	| "right-center";

export type PiSizeValue = number | `${number}%`;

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
			anchor: PiOverlayAnchor;
			width?: PiSizeValue;
			minWidth?: number;
			maxHeight?: PiSizeValue;
			margin?: number;
		},
	): PiOverlayHandle;
}

export interface PiMouseEvent {
	type: string;
	button: string;
	y?: number | undefined;
	wheelDelta?: number | undefined;
}

export interface PiKeyHelpers {
	ctrl(key: string): string;
	up: string;
	down: string;
	enter: string;
	escape: string;
	space: string;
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
			follow: "none" | "end";
			primary: boolean;
			overscroll: "chain" | "contain";
			scrollbar: "hidden" | "auto" | "always";
			scrollbarTrackStyle: (t: string) => string;
			scrollbarThumbStyle: (t: string) => string;
		},
	) => PiComponent;
	VStack: new (
		children: Array<{
			component: PiComponent;
			basis?: number | "auto";
			grow?: number;
			shrink?: number;
			minSize?: number;
			maxSize?: number;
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
	isKeyRelease?: ((data: string) => boolean) | undefined;
	isKeyRepeat?: ((data: string) => boolean) | undefined;
	Key: PiKeyHelpers;
	visibleWidth(text: string): number;
	truncateToWidth(text: string, width: number, ellipsis: string): string;
}

export interface PiTypeBoxModule {
	Type: {
		Object(props: Record<string, unknown>): unknown;
		Array(item: unknown, options?: { description?: string; minItems?: number; maxItems?: number }): unknown;
		String(options?: { description?: string; maxLength?: number }): unknown;
		Boolean(options?: { description?: string }): unknown;
		Optional(schema: unknown): unknown;
	};
}
