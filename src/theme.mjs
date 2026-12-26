// Yoop (YarnLoop) visual identity & terminal theme (ANSI 256 / truecolor friendly)

const ansi = (code) => (s) => `\x1b[${code}m${s}\x1b[0m`;

const makeBg = (seq) => (str) =>
	`${seq}${String(str).replace(/\x1b\[0m/g, `\x1b[0m${seq}`).replace(/\x1b\[49m/g, seq)}\x1b[0m`;

export const c = {
	reset: "\x1b[0m",
	bold: ansi("1"),
	dim: ansi("2"),
	italic: ansi("3"),
	// Warm amber-terracotta yarn + slate teal palette (distinct from Pi!)
	brand: ansi("38;5;215"),      // warm apricot/yarn gold
	brandBold: ansi("1;38;5;215"),
	accent: ansi("38;5;116"),     // soft slate teal
	accentBold: ansi("1;38;5;116"),
	text: (s) => s,
	muted: ansi("38;5;245"),
	subtle: ansi("38;5;240"),
	ok: ansi("38;5;114"),
	warn: ansi("38;5;221"),
	err: ansi("38;5;203"),
	userText: ansi("38;5;254"),
	toolTitle: ansi("1;38;5;253"),
	toolArg: ansi("38;5;250"),
	toolOutput: ansi("38;5;248"),
	toolError: ansi("38;5;216"),
	border: ansi("38;5;238"),
	borderFocus: ansi("38;5;215"),
	selectedBg: ansi("48;5;237;38;5;223"),
};

export function buildYoopLogo(tagline = "开启你的Yarn Loop") {
	return [
		"  ╭──╮  ╭──╮",
		"  ╰╮ ╰──╯ ╭╯   Yoop",
		`   ╰╮ ╭╮ ╭╯    ${tagline}`,
		"    ╰─╯╰─╯",
	];
}

export const YOOP_LOGO = buildYoopLogo("开启你的Yarn Loop");

export const YOOP_MINI_LOGO = `${c.brandBold("◈ Yoop")} ${c.subtle("· YarnLoop")}`;

// Pi-style subtle full-width backgrounds (no name prefixes needed)
export const userMessageBg = makeBg("\x1b[48;2;36;42;75m");
export const toolPendingBg = makeBg("\x1b[48;2;56;59;70m");
export const toolSuccessBg = makeBg("\x1b[48;2;34;58;49m");
export const toolErrorBg = makeBg("\x1b[48;2;70;39;35m");
export const overlayBg = makeBg("\x1b[48;5;235m");
export const footerBg = makeBg("\x1b[48;5;234m");

export function createSelectListTheme() {
	return {
		selectedPrefix: (t) => c.brandBold(t),
		selectedText: (t) => c.brandBold(t),
		description: (t) => c.muted(t),
		scrollInfo: (t) => c.subtle(t),
		noMatch: (t) => c.muted(t),
	};
}

export function createEditorTheme() {
	return {
		borderColor: (s) => c.borderFocus(s),
		selectList: createSelectListTheme(),
	};
}

export function createMarkdownTheme() {
	return {
		heading: (t) => c.brandBold(t),
		link: (t) => c.accent(t),
		linkUrl: (t) => c.subtle(t),
		code: (t) => c.accent(t),
		codeBlock: (t) => t,
		codeBlockBorder: (t) => c.subtle(t),
		quote: (t) => c.muted(t),
		quoteBorder: (t) => c.subtle(t),
		hr: (t) => c.subtle(t),
		listBullet: (t) => c.brand(t),
		bold: (t) => c.bold(t),
		italic: (t) => c.italic(t),
		strikethrough: (t) => `\x1b[9m${t}\x1b[0m`,
		underline: (t) => `\x1b[4m${t}\x1b[0m`,
	};
}
