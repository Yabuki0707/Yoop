import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { withFileLock } from "./file-lock.js";
import { ensurePrivateAgentDir, getYoopPaths, writeJsonAtomic } from "./paths.js";
import type {
	ConfiguredModelEntry,
	ConfiguredProvider,
	PiProviderCompat,
	PiProviderConfig,
	ProviderApi,
	ProviderGroupSummary,
	ProviderPreset,
} from "./provider-types.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PRESETS_FILE = path.resolve(__dirname, "..", "..", "data", "providers.json");

const VALID_APIS: readonly ProviderApi[] = [
	"openai-completions",
	"openai-responses",
	"anthropic-messages",
	"google-generative-ai",
];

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

function isPlainObject(value: unknown): value is Record<string, unknown> {
	return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function parseModelEntry(raw: unknown, providerId: string, warn: (msg: string) => void): ConfiguredModelEntry | null {
	if (!isPlainObject(raw) || typeof raw.id !== "string" || !raw.id.trim()) {
		warn(`厂商 ${providerId} 的模型条目缺少有效 id，已忽略`);
		return null;
	}
	const entry: ConfiguredModelEntry = { id: raw.id };
	if (typeof raw.name === "string") entry.name = raw.name;
	if (typeof raw.reasoning === "boolean") entry.reasoning = raw.reasoning;
	if (typeof raw.contextWindow === "number" && Number.isFinite(raw.contextWindow)) entry.contextWindow = raw.contextWindow;
	if (typeof raw.maxTokens === "number" && Number.isFinite(raw.maxTokens)) entry.maxTokens = raw.maxTokens;
	if (
		Array.isArray(raw.input) &&
		raw.input.every((item): item is "text" | "image" => item === "text" || item === "image")
	) {
		entry.input = [...raw.input];
	}
	return entry;
}

function parseProviderEntry(raw: unknown, index: number, warn: (msg: string) => void): ConfiguredProvider | null {
	if (!isPlainObject(raw)) {
		warn(`providers.json 第 ${index + 1} 条不是对象，已忽略`);
		return null;
	}
	const id = raw.id;
	const label = typeof id === "string" && id.trim() ? id : `第 ${index + 1} 条`;
	const fail = (detail: string): null => {
		warn(`providers.json 条目 ${label} 无效（${detail}），已忽略`);
		return null;
	};
	if (typeof raw.id !== "string" || !raw.id.trim()) return fail("缺少 id");
	if (typeof raw.presetId !== "string" || !raw.presetId.trim()) return fail("缺少 presetId");
	if (typeof raw.name !== "string" || !raw.name.trim()) return fail("缺少 name");
	if (typeof raw.api !== "string" || !(VALID_APIS as readonly string[]).includes(raw.api)) return fail("api 枚举无效");
	if (typeof raw.baseUrl !== "string" || !raw.baseUrl.trim()) return fail("缺少 baseUrl");
	if (typeof raw.apiKey !== "string") return fail("缺少 apiKey");
	if (typeof raw.enabled !== "boolean") return fail("enabled 必须为 boolean");
	if (!Array.isArray(raw.models)) return fail("models 必须为数组");

	const models: ConfiguredModelEntry[] = [];
	for (const item of raw.models) {
		const model = parseModelEntry(item, raw.id, warn);
		if (model) models.push(model);
	}
	const entry: ConfiguredProvider = {
		id: raw.id,
		presetId: raw.presetId,
		name: raw.name,
		api: raw.api as ProviderApi,
		baseUrl: raw.baseUrl,
		apiKey: raw.apiKey,
		enabled: raw.enabled,
		models,
	};
	if (typeof raw.piBuiltinId === "string" && raw.piBuiltinId.trim()) entry.piBuiltinId = raw.piBuiltinId;
	if (typeof raw.thinkingFormat === "string" && raw.thinkingFormat.trim()) entry.thinkingFormat = raw.thinkingFormat;
	if (isPlainObject(raw.headers)) {
		const headers: Record<string, string> = {};
		for (const [key, value] of Object.entries(raw.headers)) {
			if (typeof value === "string") headers[key] = value;
		}
		if (Object.keys(headers).length > 0) entry.headers = headers;
	}
	return entry;
}

export function loadConfiguredProviders(onWarning?: (message: string) => void): ConfiguredProvider[] {
	const file = getProvidersFilePath();
	if (!fs.existsSync(file)) return [];
	const warn = (msg: string): void => {
		onWarning?.(msg);
	};
	let raw: unknown;
	try {
		raw = JSON.parse(fs.readFileSync(file, "utf8")) as unknown;
	} catch (err) {
		warn(`providers.json 解析失败，已忽略：${err instanceof Error ? err.message : String(err)}`);
		return [];
	}
	if (!Array.isArray(raw)) {
		warn("providers.json 顶层必须是数组，已忽略");
		return [];
	}
	const out: ConfiguredProvider[] = [];
	for (let i = 0; i < raw.length; i++) {
		const entry = parseProviderEntry(raw[i], i, warn);
		if (entry) out.push(entry);
	}
	return out;
}

function readRawProviderArray(filePath: string): unknown[] {
	if (!fs.existsSync(filePath)) return [];
	try {
		const raw = JSON.parse(fs.readFileSync(filePath, "utf8")) as unknown;
		return Array.isArray(raw) ? raw : [];
	} catch {
		return [];
	}
}

export function saveConfiguredProvider(entry: ConfiguredProvider): void {
	ensurePrivateAgentDir();
	const file = getProvidersFilePath();
	withFileLock(file, () => {
		const current = readRawProviderArray(file).filter(
			(item) => !(isPlainObject(item) && item.id === entry.id),
		);
		writeJsonAtomic(file, [...current, entry], { mode: 0o600 });
	});
}

export function removeConfiguredProvider(id: string): void {
	ensurePrivateAgentDir();
	const file = getProvidersFilePath();
	withFileLock(file, () => {
		const next = readRawProviderArray(file).filter((item) => !(isPlainObject(item) && item.id === id));
		writeJsonAtomic(file, next, { mode: 0o600 });
	});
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
