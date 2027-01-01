import type { PiComponent, PiEditorTheme, PiMarkdownTheme, PiSelectListTheme } from "../agent/pi-bridge.js";

const ansi = (code: string) => (s: string): string => `\x1b[${code}m${s}\x1b[0m`;

const makeBg = (seq: string) => (str: string): string =>
	`${seq}${String(str).replace(/\x1b\[0m/g, `\x1b[0m${seq}`).replace(/\x1b\[49m/g, seq)}\x1b[0m`;

export const c = {
	reset: "\x1b[0m",
	bold: ansi("1"),
	dim: ansi("2"),
	italic: ansi("3"),
	brand: ansi("38;5;215"),
	brandBold: ansi("1;38;5;215"),
	accent: ansi("38;5;116"),
	accentBold: ansi("1;38;5;116"),
	text: (s: string): string => s,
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
	optionText: ansi("38;5;250"),
	optionSelectedText: ansi("1;38;5;255"),
	optionSelectedDesc: ansi("38;5;251"),
	border: ansi("38;5;239"),
	cardBorder: ansi("38;5;243"),
	borderFocus: ansi("38;5;215"),
	selectedBg: ansi("48;2;64;49;34;38;5;255"),
};

const LOGO_PALETTE: Record<string, string> = {
	a: "251;191;36",
	b: "253;224;71",
	c: "245;158;11",
	d: "154;52;18",
	e: "180;83;9",
	f: "249;115;22",
	g: "217;119;6",
	h: "234;88;12",
};

const LOGO_PIXELS = [
	".aaaa......bbbb.",
	".aaaaa....bbbbb.",
	"aaa.aaa..bbb.bbb",
	"aaa..aa..bb..bbb",
	".cc..ccdaaa..aa.",
	".ccc..daaa..aaa.",
	"..ccc..aa..aaa..",
	"...cceaaadeaa...",
	"...eefffddgee...",
	".....ffeegg.....",
	".....ff..gg.....",
	".....ff..ff.....",
	".....hh..hh.....",
	".....hh..hh.....",
	".....hhhhhh.....",
	"......hhhh......",
];

function renderLogoRow(top: string, bottom: string, colorized: boolean): string {
	let out = "";
	for (let x = 0; x < top.length; x++) {
		const t = LOGO_PALETTE[top[x] ?? ""];
		const b = LOGO_PALETTE[bottom[x] ?? ""];
		if (!t && !b) {
			out += " ";
		} else if (t && !b) {
			out += colorized ? `\x1b[38;2;${t}m▀\x1b[0m` : "▀";
		} else if (!t && b) {
			out += colorized ? `\x1b[38;2;${b}m▄\x1b[0m` : "▄";
		} else if (colorized) {
			out += `\x1b[38;2;${t};48;2;${b}m▀\x1b[0m`;
		} else {
			out += "█";
		}
	}
	return out;
}

export function buildYoopLogo(
	tagline: string,
	colorized = !process.env.NO_COLOR,
): string[] {
	const lines: string[] = [];
	const rows = LOGO_PIXELS.length / 2;
	for (let i = 0; i < rows; i++) {
		const mark = `  ${renderLogoRow(LOGO_PIXELS[i * 2] ?? "", LOGO_PIXELS[i * 2 + 1] ?? "", colorized)}`;
		if (i === 3) {
			lines.push(`${mark}    ${colorized ? c.bold("Yoop") : "Yoop"}`);
		} else if (i === 4) {
			lines.push(`${mark}    ${colorized ? c.muted(tagline) : tagline}`);
		} else {
			lines.push(mark);
		}
	}
	return lines;
}

export const userMessageBg = makeBg("\x1b[48;2;36;42;75m");
export const agentPromptBg = makeBg("\x1b[48;2;28;46;56m");
export const toolPendingBg = makeBg("\x1b[48;2;56;59;70m");
export const toolSuccessBg = makeBg("\x1b[48;2;34;58;49m");
export const toolErrorBg = makeBg("\x1b[48;2;70;39;35m");
export const overlayBg = makeBg("\x1b[48;2;26;28;34m");
export const selectedRowBg = makeBg("\x1b[48;2;64;49;34m");
export const footerBg = makeBg("\x1b[48;5;234m");

export function createSelectListTheme(): PiSelectListTheme {
	return {
		selectedPrefix: (t) => c.brandBold(t),
		selectedText: (t) => selectedRowBg(c.optionSelectedText(t)),
		description: (t) => c.muted(t),
		scrollInfo: (t) => c.subtle(t),
		noMatch: (t) => c.muted(t),
	};
}

export function createEditorTheme(): PiEditorTheme {
	return {
		borderColor: (s) => c.borderFocus(s),
		selectList: createSelectListTheme(),
	};
}

export function createMarkdownTheme(): PiMarkdownTheme {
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

export function makeDivider(ch = "─", colorFn: (s: string) => string = c.border): PiComponent {
	return {
		invalidate() {},
		render(width: number): string[] {
			return [colorFn(ch.repeat(Math.max(10, width)))];
		},
	};
}

export function shortPath(p: string | null | undefined): string {
	if (!p) return "";
	const rawHome = process.env.USERPROFILE || process.env.HOME || "";
	const home = rawHome.length > 1 ? rawHome.replace(/[\\/]+$/, "") : rawHome;
	if (!home) return p;
	const fold = (s: string): string => (process.platform === "win32" ? s.toLowerCase() : s);
	const foldedHome = fold(home);
	const foldedPath = fold(p);
	if (foldedPath === foldedHome) return "~";
	if (foldedPath.startsWith(foldedHome)) {
		const sep = p[home.length];
		if (sep === "/" || sep === "\\") return `~${p.slice(home.length)}`;
	}
	return p;
}
