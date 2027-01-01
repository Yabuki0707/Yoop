import type {
	PiComponent,
	PiContainer,
	PiEditor,
	PiTuiAltScreen,
	PiTuiModule,
} from "../agent/pi-bridge.js";
import type { TranscriptEntry } from "../agent/session-history.js";
import { t } from "../core/i18n.js";
import type { LanguageCode } from "../core/types.js";
import { buildYoopLogo, c, createEditorTheme, createMarkdownTheme, makeDivider, overlayBg, userMessageBg } from "./theme.js";
import type { ThinkingBlockController } from "./thinking-block.js";

export interface BuiltLayout {
	headerBox: PiContainer;
	transcript: PiContainer;
	subagentContainer: PiContainer;
	promptContainer: PiContainer;
	editor: PiEditor;
}

export function buildMainLayout(
	tuiLib: PiTuiModule,
	tui: PiTuiAltScreen,
	statusBar: PiComponent,
	onSubmit: (text: string) => void,
): BuiltLayout {
	const headerBox = new tuiLib.Container();
	const transcript = new tuiLib.Container();
	const documentBox = new tuiLib.Container();
	documentBox.addChild(headerBox);
	documentBox.addChild(transcript);

	const transcriptScroll = new tuiLib.ScrollView(documentBox, {
		follow: "end",
		primary: true,
		overscroll: "contain",
		scrollbar: "auto",
		scrollbarTrackStyle: (s) => c.subtle(s),
		scrollbarThumbStyle: (s) => c.muted(s),
	});

	const subagentContainer = new tuiLib.Container();
	const promptContainer = new tuiLib.Container();
	const editor = new tuiLib.Editor(tui, createEditorTheme(), { paddingX: 1, autocompleteMaxVisible: 8 });
	editor.onSubmit = onSubmit;

	const dock = new tuiLib.VStack([
		{ component: subagentContainer, shrink: 1, minSize: 0 },
		{ component: promptContainer, shrink: 1, minSize: 0 },
		{ component: editor, shrink: 1, minSize: 3 },
		{ component: statusBar, shrink: 0, minSize: 1 },
	]);
	const root = new tuiLib.VStack([
		{ component: transcriptScroll, basis: 0, grow: 1, shrink: 1, minSize: 1 },
		{ component: dock, basis: "auto", grow: 0, shrink: 1, minSize: 4 },
	]);
	tui.setLayoutRoot(root);

	return { headerBox, transcript, subagentContainer, promptContainer, editor };
}

export function renderHeaderBanner(
	tuiLib: PiTuiModule,
	tui: PiTuiAltScreen,
	headerBox: PiContainer,
	tagline: string,
	headerHint: string,
): void {
	headerBox.clear();
	const logoText = buildYoopLogo(tagline).join("\n");
	headerBox.addChild(new tuiLib.Spacer(1));
	headerBox.addChild(new tuiLib.Text(logoText, 1, 0));
	headerBox.addChild(new tuiLib.Text(c.subtle(`  ${headerHint}`), 1, 0));
	headerBox.addChild(new tuiLib.Spacer(1));
	headerBox.addChild(makeDivider("─", c.border));
	tui.requestRender();
}

export function appendUserMessageToTranscript(
	tuiLib: PiTuiModule,
	tui: PiTuiAltScreen,
	transcript: PiContainer,
	text: string,
): void {
	transcript.addChild(new tuiLib.Spacer(1));
	transcript.addChild(
		new tuiLib.Markdown(text, 1, 1, createMarkdownTheme(), {
			color: (s) => c.userText(s),
			bgColor: userMessageBg,
		}),
	);
	tui.requestRender();
}

export function replayTranscriptEntries(
	tuiLib: PiTuiModule,
	tui: PiTuiAltScreen,
	transcript: PiContainer,
	entries: readonly TranscriptEntry[],
	thinkingBlocks?: ThinkingBlockController | null,
): void {
	for (const entry of entries) {
		if (entry.role === "user") {
			transcript.addChild(new tuiLib.Spacer(1));
			transcript.addChild(
				new tuiLib.Markdown(entry.text, 1, 1, createMarkdownTheme(), {
					color: (s) => c.userText(s),
					bgColor: userMessageBg,
				}),
			);
		} else {
			if (entry.thinking && thinkingBlocks) {
				thinkingBlocks.addHistoricalBlock(entry.thinking);
			}
			if (entry.text.trim().length > 0) {
				transcript.addChild(new tuiLib.Spacer(1));
				transcript.addChild(new tuiLib.Markdown(entry.text, 1, 0, createMarkdownTheme()));
			}
		}
	}
	tui.requestRender();
}

export function makeScrollToEndIndicator(lang: LanguageCode): () => string {
	return () => overlayBg(c.brandBold(` ${t(lang, "scrollBottom")} `));
}
