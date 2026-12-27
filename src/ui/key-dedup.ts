import type { PiKeyHelpers } from "../agent/pi-bridge.js";

export type NavDirection = "up" | "down" | "pageUp" | "pageDown";

export interface NavKeyDeduperOptions {
	windowMs?: number | undefined;
	nowFn?: (() => number) | undefined;
	matchesKey?: ((data: string, key: string) => boolean) | undefined;
	keyHelpers?: PiKeyHelpers | undefined;
	isKeyRepeat?: ((data: string) => boolean) | undefined;
}

export function detectNavDirection(
	data: string,
	matchesKey?: (data: string, key: string) => boolean,
	keys?: PiKeyHelpers,
): NavDirection | null {
	if (matchesKey && keys) {
		if (matchesKey(data, keys.up)) return "up";
		if (matchesKey(data, keys.down)) return "down";
		if (matchesKey(data, keys.pageUp)) return "pageUp";
		if (matchesKey(data, keys.pageDown)) return "pageDown";
		return null;
	}
	if (data === "\x1b[A" || data === "\x1bOA" || /^\x1b\[1;1(?::\d+)?A$/.test(data)) return "up";
	if (data === "\x1b[B" || data === "\x1bOB" || /^\x1b\[1;1(?::\d+)?B$/.test(data)) return "down";
	if (data === "\x1b[5~" || /^\x1b\[5;1(?::\d+)?~$/.test(data)) return "pageUp";
	if (data === "\x1b[6~" || /^\x1b\[6;1(?::\d+)?~$/.test(data)) return "pageDown";
	return null;
}

/**
 * Filters Windows ConPTY / VT-input dual-emission duplicate navigation sequences
 * (where one physical arrow press emits two CSI sequences within a few ms),
 * while allowing legitimate held-key repeats (Kitty `:2` or OS repeat >= 30ms)
 * and immediate direction reversals.
 */
export function createNavKeyDeduper(opts: NavKeyDeduperOptions = {}): (data: string) => boolean {
	const windowMs = opts.windowMs ?? 24;
	const nowFn = opts.nowFn ?? Date.now;
	let lastDir: NavDirection | null = null;
	let lastAt = -Infinity;

	return (data: string): boolean => {
		const dir = detectNavDirection(data, opts.matchesKey, opts.keyHelpers);
		if (!dir) return false;
		if (opts.isKeyRepeat?.(data)) {
			lastDir = dir;
			lastAt = nowFn();
			return false;
		}
		const now = nowFn();
		if (dir === lastDir && now - lastAt < windowMs) {
			return true;
		}
		lastDir = dir;
		lastAt = now;
		return false;
	};
}
