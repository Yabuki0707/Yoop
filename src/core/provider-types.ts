export type ProviderApi =
	| "openai-completions"
	| "openai-responses"
	| "anthropic-messages"
	| "google-generative-ai";

export type ProviderMode = "api" | "subscription" | "local" | "gateway" | "custom";
export type ProviderRegion = "cn" | "global" | "local" | "any";
export type DiscoveryKind = "none" | "openai" | "ollama" | "magpie" | "gemini";

export interface ProviderPreset {
	presetId: string;
	group: string;
	groupLabel: string;
	label: string;
	mode: ProviderMode;
	region: ProviderRegion;
	api: ProviderApi;
	baseUrl: string;
	envKey: string;
	piBuiltinId?: string | undefined;
	defaultApiKey?: string | undefined;
	requiresApiKey: boolean;
	discoveryKind: DiscoveryKind;
	thinkingFormat?: string | undefined;
	sampleModels: string[];
}

export interface ProviderGroupSummary {
	group: string;
	groupLabel: string;
	presets: ProviderPreset[];
}

export interface ConfiguredModelEntry {
	id: string;
	name?: string | undefined;
	reasoning?: boolean | undefined;
	contextWindow?: number | undefined;
	maxTokens?: number | undefined;
	input?: Array<"text" | "image"> | undefined;
}

export interface ConfiguredProvider {
	id: string;
	presetId: string;
	piBuiltinId?: string | undefined;
	name: string;
	api: ProviderApi;
	baseUrl: string;
	apiKey: string;
	enabled: boolean;
	models: ConfiguredModelEntry[];
	headers?: Record<string, string> | undefined;
	thinkingFormat?: string | undefined;
}

export interface DiscoveredModel {
	id: string;
	name?: string | undefined;
	reasoning?: boolean | undefined;
	contextWindow?: number | undefined;
	maxTokens?: number | undefined;
	input?: Array<"text" | "image"> | undefined;
}

export interface ModelDiscoveryResult {
	ok: boolean;
	models: DiscoveredModel[];
	error?: string | undefined;
}

export interface PiProviderCompat {
	supportsDeveloperRole?: boolean | undefined;
	supportsStore?: boolean | undefined;
	thinkingFormat?: string | undefined;
}

export interface PiProviderConfig {
	name: string;
	baseUrl: string;
	apiKey: string;
	api: ProviderApi;
	headers?: Record<string, string> | undefined;
	compat?: PiProviderCompat | undefined;
	models: Array<{
		id: string;
		name: string;
		reasoning?: boolean | undefined;
		contextWindow?: number | undefined;
		maxTokens?: number | undefined;
		input?: Array<"text" | "image"> | undefined;
		cost: { input: number; output: number; cacheRead: number; cacheWrite: number };
	}>;
}
