import type { PiEditor, PiTuiAltScreen, PiTuiModule } from "../agent/pi-bridge.js";

export interface ShortcutHost {
	hasActiveOverlay: () => boolean;
	isBusy: () => boolean;
	hasRunningSubagents: () => boolean;
	getEditor: () => PiEditor | null;
	onAbort: () => void;
	onToggleTools: () => void;
	onToggleThinking?: () => void;
	onQuit: () => void;
}

export function bindAppShortcuts(
	tuiLib: PiTuiModule,
	tui: PiTuiAltScreen,
	host: ShortcutHost,
): void {
	tui.addInputListener((data) => {
		if (host.hasActiveOverlay()) return undefined;
		if (tuiLib.isKeyRelease?.(data)) return undefined;
		if (
			tuiLib.matchesKey(data, tuiLib.Key.escape) &&
			(host.isBusy() || host.hasRunningSubagents())
		) {
			host.onAbort();
			return { consume: true };
		}
		if (tuiLib.matchesKey(data, tuiLib.Key.ctrl("q"))) {
			host.onQuit();
			return { consume: true };
		}
		if (tuiLib.matchesKey(data, tuiLib.Key.ctrl("d")) && host.getEditor()?.getText() === "") {
			host.onQuit();
			return { consume: true };
		}
		if (tuiLib.matchesKey(data, tuiLib.Key.ctrl("o"))) {
			host.onToggleTools();
			return { consume: true };
		}
		if (tuiLib.matchesKey(data, tuiLib.Key.ctrl("t"))) {
			host.onToggleThinking?.();
			return { consume: true };
		}
		return undefined;
	});
}
