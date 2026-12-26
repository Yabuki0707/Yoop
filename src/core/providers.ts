import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ensureDir, getYoopPaths, readJsonSafe, writeJsonAtomic } from "./paths.js";
import type {
	ConfiguredProvider,
	PiProviderCompat,
	PiProviderConfig,
	ProviderGroupSummary,
	ProviderPreset,
} from "./provider-types.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PRESETS_FILE = path.resolve(__dirname, "..", "..", "data", "providers.json");

let cachedPresets: ProviderPreset[] | null = null;

export function listProviderPresets(): ProviderPreset[] {
	if (cachedPresets) return cachedPresets;
	const raw = fs.readFileSync(PRESETS_FILE, "utf8");
	cachedPresets = JSON.parse(raw) as ProviderPreset[];
	return cachedPresets;
}

export function getProviderPreset(presetId: string): ProviderPreset | undefined {
	return listProviderPresets().find((p) => p.presetId === presetId);
}

export function listProviderGroups(): ProviderGroupSummary[] {
	const groups: ProviderGroupSummary[] = [];
	const byId = new Map<string, ProviderGroupSummary>();
	for (const preset of listProviderPresets()) {
		let g = byId.get(preset.group);
		if (!g) {
			g = { group: preset.group, groupLabel: preset.groupLabel, presets: [] };
			byId.set(preset.group, g);
			groups.push(g);
		}
		g.presets.push(preset);
	}
	return groups;
}

export function getProvidersFilePath(): string {
	return path.join(getYoopPaths().agentDir, "providers.json");
}

export function loadConfiguredProviders(): ConfiguredProvider[] {
	const file = getProvidersFilePath();
	const raw = readJsonSafe<unknown>(file, []);
	if (!Array.isArray(raw)) return [];
	return raw.filter((item): item is ConfiguredProvider => {
		if (!item || typeof item !== "object") return false;
		const rec = item as Partial<ConfiguredProvider>;
		return typeof rec.id === "string" && rec.id.length > 0 && typeof rec.api === "string";
	});
}

export function saveConfiguredProvider(entry: ConfiguredProvider): void {
	const paths = getYoopPaths();
	ensureDir(paths.agentDir);
	const current = loadConfiguredProviders().filter((p) => p.id !== entry.id);
	writeJsonAtomic(getProvidersFilePath(), [...current, entry]);
}

export function removeConfiguredProvider(id: string): void {
	const next = loadConfiguredProviders().filter((p) => p.id !== id);
	writeJsonAtomic(getProvidersFilePath(), next);
}

export function buildPiProviderRegistration(entry: ConfiguredProvider): PiProviderConfig {
	const preset = getProviderPreset(entry.presetId);
	const apiKey = entry.apiKey.trim() || preset?.defaultApiKey || (preset?.envKey ? `$${preset.envKey}` : "none");
	const thinkingFormat = entry.thinkingFormat ?? preset?.thinkingFormat;

	let compat: PiProviderCompat | undefined;
	if (entry.api === "openai-completions") {
		compat = {
			supportsDeveloperRole: false,
			supportsStore: false,
			...(thinkingFormat ? { thinkingFormat } : {}),
		};
	}

	const zeroCost = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
	const models = entry.models.map((m) => ({
		id: m.id,
		name: m.name || m.id,
		...(m.reasoning !== undefined ? { reasoning: m.reasoning } : {}),
		...(m.contextWindow !== undefined ? { contextWindow: m.contextWindow } : {}),
		...(m.maxTokens !== undefined ? { maxTokens: m.maxTokens } : {}),
		...(m.input !== undefined ? { input: m.input } : {}),
		cost: zeroCost,
	}));

	return {
		name: entry.name,
		baseUrl: entry.baseUrl.replace(/\/+$/, ""),
		apiKey,
		api: entry.api,
		...(entry.headers ? { headers: entry.headers } : {}),
		...(compat ? { compat } : {}),
		models,
	};
}
