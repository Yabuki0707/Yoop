import type { PiEditor, PiTuiAltScreen, PiTuiModule } from "../agent/pi-bridge.js";

export type CtrlCAction = "abort" | "clear_editor" | "warn_exit" | "quit";

export interface CtrlCContext {
	isBusy: boolean;
	hasRunningSubagents: boolean;
	hasEditorText: boolean;
	now?: number | undefined;
}

export class CtrlCGuard {
	private lastWarnAt: number | null = null;

	constructor(private readonly windowMs = 2000) {}

	handle(ctx: CtrlCContext): CtrlCAction {
		const now = ctx.now ?? Date.now();
		if (ctx.isBusy || ctx.hasRunningSubagents) {
			this.lastWarnAt = null;
			return "abort";
		}
		if (ctx.hasEditorText) {
			this.lastWarnAt = null;
			return "clear_editor";
		}
		if (this.lastWarnAt !== null && now - this.lastWarnAt <= this.windowMs) {
			this.lastWarnAt = null;
			return "quit";
		}
		this.lastWarnAt = now;
		return "warn_exit";
	}

	reset(): void {
		this.lastWarnAt = null;
	}
}

export const EXIT_WARN_TEXT = "再按一次 Ctrl+C 退出";

export interface ShortcutHost {
	hasActiveOverlay: () => boolean;
	isBusy: () => boolean;
	hasRunningSubagents: () => boolean;
	getEditor: () => PiEditor | null;
	getStatusText: () => string;
	setStatusText: (text: string) => void;
	onAbort: () => void;
	onToggleTools: () => void;
	onQuit: () => void;
}

export function bindAppShortcuts(
	tuiLib: PiTuiModule,
	tui: PiTuiAltScreen,
	host: ShortcutHost,
): void {
	const guard = new CtrlCGuard(2000);
	let timer: ReturnType<typeof setTimeout> | null = null;

	const flashStatus = (text: string, ms: number): void => {
		if (timer) clearTimeout(timer);
		host.setStatusText(text);
		tui.requestRender();
		timer = setTimeout(() => {
			if (host.getStatusText() === text) {
				host.setStatusText("");
				tui.requestRender();
			}
			timer = null;
		}, ms);
		if (typeof timer.unref === "function") timer.unref();
	};

	tui.addInputListener((data) => {
		if (host.hasActiveOverlay()) return undefined;
		if (tuiLib.matchesKey(data, tuiLib.Key.ctrl("c"))) {
			const editor = host.getEditor();
			const action = guard.handle({
				isBusy: host.isBusy(),
				hasRunningSubagents: host.hasRunningSubagents(),
				hasEditorText: (editor?.getText() ?? "").length > 0,
			});
			if (action === "abort") host.onAbort();
			else if (action === "clear_editor") {
				editor?.setText("");
				flashStatus("已清空输入", 1500);
			} else if (action === "warn_exit") {
				flashStatus(EXIT_WARN_TEXT, 2000);
			} else {
				host.onQuit();
			}
			return { consume: true };
		}
		if (host.getStatusText() === EXIT_WARN_TEXT) {
			guard.reset();
			host.setStatusText("");
			tui.requestRender();
		}
		if (tuiLib.matchesKey(data, tuiLib.Key.ctrl("d")) && host.getEditor()?.getText() === "") {
			host.onQuit();
			return { consume: true };
		}
		if (tuiLib.matchesKey(data, tuiLib.Key.ctrl("o"))) {
			host.onToggleTools();
			return { consume: true };
		}
		return undefined;
	});
}
