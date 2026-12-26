import type { PiEditor, PiTuiAltScreen, PiTuiModule } from "../agent/pi-bridge.js";

export type CtrlCAction = "abort" | "noop";

export interface CtrlCContext {
	isBusy: boolean;
	hasRunningSubagents: boolean;
}

export class CtrlCGuard {
	handle(ctx: CtrlCContext): CtrlCAction {
		return ctx.isBusy || ctx.hasRunningSubagents ? "abort" : "noop";
	}

	reset(): void {}
}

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
	const guard = new CtrlCGuard();

	tui.addInputListener((data) => {
		if (host.hasActiveOverlay()) return undefined;
		if (tuiLib.matchesKey(data, tuiLib.Key.ctrl("c"))) {
			const action = guard.handle({
				isBusy: host.isBusy(),
				hasRunningSubagents: host.hasRunningSubagents(),
			});
			if (action === "abort") {
				host.onAbort();
				return { consume: true };
			}
			return undefined;
		}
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
		return undefined;
	});
}
