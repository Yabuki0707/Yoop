import { buildPiProviderRegistration, getProviderPreset } from "../core/providers.js";
import type { ConfiguredProvider } from "../core/provider-types.js";
import type { PiModelRuntime } from "./pi-bridge.js";

function resolveApiKeyValue(raw: string): string {
	const trimmed = raw.trim();
	if (trimmed.startsWith("$") && /^[A-Za-z_][A-Za-z0-9_]*$/.test(trimmed.slice(1))) {
		return process.env[trimmed.slice(1)] ?? "";
	}
	return trimmed;
}

function isPureBuiltin(entry: ConfiguredProvider): boolean {
	if (!entry.piBuiltinId) return false;
	const preset = getProviderPreset(entry.presetId);
	const sameUrl = !preset || entry.baseUrl.replace(/\/+$/, "") === preset.baseUrl.replace(/\/+$/, "");
	return sameUrl && entry.models.length === 0;
}

export async function syncProviderToRuntime(
	runtime: PiModelRuntime,
	entry: ConfiguredProvider,
): Promise<void> {
	if (!entry.enabled) {
		await removeProviderFromRuntime(runtime, entry);
		return;
	}
	if (isPureBuiltin(entry) && entry.piBuiltinId) {
		const key = resolveApiKeyValue(entry.apiKey);
		if (key && typeof runtime.setRuntimeApiKey === "function") {
			await runtime.setRuntimeApiKey(entry.piBuiltinId, key);
		}
		return;
	}
	if (typeof runtime.registerProvider === "function") {
		runtime.registerProvider(entry.id, buildPiProviderRegistration(entry));
	}
}

export async function applyConfiguredProvidersToRuntime(
	runtime: PiModelRuntime,
	providers: readonly ConfiguredProvider[],
): Promise<void> {
	for (const entry of providers) {
		await syncProviderToRuntime(runtime, entry);
	}
}

export async function removeProviderFromRuntime(
	runtime: PiModelRuntime,
	entry: ConfiguredProvider,
): Promise<void> {
	if (isPureBuiltin(entry) && entry.piBuiltinId) {
		if (typeof runtime.removeRuntimeApiKey === "function") {
			await runtime.removeRuntimeApiKey(entry.piBuiltinId);
		}
		return;
	}
	if (typeof runtime.unregisterProvider === "function") {
		runtime.unregisterProvider(entry.id);
	}
}
