import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-prov-home-"));
const tmpPiDir = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-prov-pi-"));
process.env.YOOP_HOME = tmpHome;
process.env.PI_CODING_AGENT_DIR = tmpPiDir;

const {
	listProviderPresets,
	listProviderGroups,
	getProviderPreset,
	getProvidersFilePath,
	loadConfiguredProviders,
	saveConfiguredProvider,
	removeConfiguredProvider,
	buildPiProviderRegistration,
} = await import("../dist/core/providers.js");
const { discoverProviderModels } = await import("../dist/core/provider-discovery.js");
const {
	applyConfiguredProvidersToRuntime,
	removeProviderFromRuntime,
} = await import("../dist/agent/provider-runtime.js");

const EXPECTED_GROUPS = [
	"deepseek",
	"mimo",
	"minimax",
	"glm",
	"bailian",
	"kimi",
	"stepfun",
	"openrouter",
	"siliconflow",
	"opencode",
	"tencent",
	"gemini",
	"volcengine",
	"ollama",
	"lmstudio",
	"magpie",
	"ccswitch",
	"custom",
];

test("covers all 18 provider groups with API/subscription/region variants", () => {
	const groups = listProviderGroups();
	const groupIds = groups.map((g) => g.group);
	assert.deepEqual(groupIds, EXPECTED_GROUPS);

	const presets = listProviderPresets();
	assert.ok(presets.length >= 30);

	// Check key split variants
	const hasPreset = (id) => Boolean(getProviderPreset(id));
	assert.ok(hasPreset("mimo-api"));
	assert.ok(hasPreset("mimo-token-plan-cn"));
	assert.ok(hasPreset("mimo-token-plan-sgp"));
	assert.ok(hasPreset("mimo-token-plan-ams"));

	assert.ok(hasPreset("minimax-cn-anthropic"));
	assert.ok(hasPreset("minimax-cn-openai"));
	assert.ok(hasPreset("minimax-global-anthropic"));

	assert.ok(hasPreset("glm-cn-api"));
	assert.ok(hasPreset("glm-cn-coding"));
	assert.ok(hasPreset("glm-global-api"));
	assert.ok(hasPreset("glm-global-coding"));

	assert.ok(hasPreset("bailian-cn-api"));
	assert.ok(hasPreset("bailian-intl-api"));
	assert.ok(hasPreset("bailian-cn-coding"));
	assert.ok(hasPreset("bailian-intl-coding"));
	assert.ok(hasPreset("bailian-token-plan-cn"));
	assert.ok(hasPreset("bailian-token-plan-global"));

	assert.ok(hasPreset("kimi-code-cn"));
	assert.ok(hasPreset("kimi-code-global"));
	assert.ok(hasPreset("kimi-cn-api"));
	assert.ok(hasPreset("kimi-global-api"));

	assert.ok(hasPreset("stepfun-cn-api"));
	assert.ok(hasPreset("stepfun-global-api"));
	assert.ok(hasPreset("stepfun-cn-step-plan"));

	assert.ok(hasPreset("opencode-zen"));
	assert.ok(hasPreset("opencode-go"));

	assert.ok(hasPreset("tencent-hunyuan-api"));
	assert.ok(hasPreset("tencent-lkeap-api"));
	assert.ok(hasPreset("tencent-coding-plan"));

	assert.ok(hasPreset("volcengine-ark-api"));
	assert.ok(hasPreset("volcengine-ark-coding"));

	assert.ok(hasPreset("ccswitch-openai"));
	assert.ok(hasPreset("ccswitch-anthropic"));
});

test("persists configured providers strictly under YOOP_HOME and never touches PI dir", () => {
	const file = getProvidersFilePath();
	assert.ok(file.startsWith(tmpHome));
	assert.equal(loadConfiguredProviders().length, 0);

	saveConfiguredProvider({
		id: "ollama",
		presetId: "ollama",
		name: "Ollama (本地)",
		api: "openai-completions",
		baseUrl: "http://127.0.0.1:11434/v1",
		apiKey: "",
		enabled: true,
		models: [{ id: "qwen3:8b", name: "qwen3:8b", reasoning: true }],
	});
	assert.equal(loadConfiguredProviders().length, 1);
	assert.equal(fs.readdirSync(tmpPiDir).length, 0);

	saveConfiguredProvider({
		id: "ollama",
		presetId: "ollama",
		name: "Ollama Updated",
		api: "openai-completions",
		baseUrl: "http://127.0.0.1:11434/v1",
		apiKey: "",
		enabled: true,
		models: [{ id: "qwen3:14b" }],
	});
	const loaded = loadConfiguredProviders();
	assert.equal(loaded.length, 1);
	assert.equal(loaded[0].name, "Ollama Updated");
	assert.equal(loaded[0].models[0].id, "qwen3:14b");

	removeConfiguredProvider("ollama");
	assert.equal(loadConfiguredProviders().length, 0);
});

test("buildPiProviderRegistration sets compat flags, thinkingFormat, and dummy keys", () => {
	const ollamaCfg = buildPiProviderRegistration({
		id: "ollama",
		presetId: "ollama",
		name: "Ollama",
		api: "openai-completions",
		baseUrl: "http://127.0.0.1:11434/v1",
		apiKey: "",
		enabled: true,
		models: [{ id: "llama3.3" }],
	});
	assert.equal(ollamaCfg.apiKey, "ollama");
	assert.equal(ollamaCfg.compat?.supportsDeveloperRole, false);
	assert.equal(ollamaCfg.compat?.supportsStore, false);

	const lmCfg = buildPiProviderRegistration({
		id: "lmstudio",
		presetId: "lmstudio",
		name: "LM Studio",
		api: "openai-completions",
		baseUrl: "http://127.0.0.1:1234/v1",
		apiKey: "",
		enabled: true,
		models: [{ id: "local-model" }],
	});
	assert.equal(lmCfg.apiKey, "lm-studio");

	const magpieCfg = buildPiProviderRegistration({
		id: "magpie",
		presetId: "magpie",
		name: "Magpie",
		api: "openai-completions",
		baseUrl: "http://127.0.0.1:3425/v1",
		apiKey: "",
		enabled: true,
		models: [{ id: "zhipu/glm-5.3" }],
	});
	assert.equal(magpieCfg.apiKey, "yoop");

	const ccCfg = buildPiProviderRegistration({
		id: "ccswitch-openai",
		presetId: "ccswitch-openai",
		name: "CC-Switch",
		api: "openai-completions",
		baseUrl: "http://127.0.0.1:15721/v1",
		apiKey: "",
		enabled: true,
		models: [{ id: "auto" }],
	});
	assert.equal(ccCfg.apiKey, "PROXY_MANAGED");

	const glmCfg = buildPiProviderRegistration({
		id: "glm-cn-api",
		presetId: "glm-cn-api",
		name: "GLM",
		api: "openai-completions",
		baseUrl: "https://open.bigmodel.cn/api/paas/v4",
		apiKey: "sk-test",
		enabled: true,
		models: [{ id: "glm-5.3" }],
	});
	assert.equal(glmCfg.compat?.thinkingFormat, "zai");
	assert.equal(glmCfg.compat?.supportsDeveloperRole, false);

	const bailianCfg = buildPiProviderRegistration({
		id: "bailian-cn-api",
		presetId: "bailian-cn-api",
		name: "Bailian",
		api: "openai-completions",
		baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
		apiKey: "sk-test",
		enabled: true,
		models: [{ id: "qwen3.7-plus" }],
	});
	assert.equal(bailianCfg.compat?.thinkingFormat, "qwen");
	assert.equal(bailianCfg.compat?.supportsDeveloperRole, false);
});

test("discoverProviderModels handles ollama, magpie, openai, gemini, and errors", async () => {
	// Ollama /api/tags
	const ollamaRes = await discoverProviderModels({
		baseUrl: "http://127.0.0.1:11434/v1",
		discoveryKind: "ollama",
		fetchImpl: async (url) => {
			assert.equal(url, "http://127.0.0.1:11434/api/tags");
			return { ok: true, status: 200, json: async () => ({ models: [{ name: "qwen3:8b" }, { name: "gemma3:12b" }] }) };
		},
	});
	assert.equal(ollamaRes.ok, true);
	assert.deepEqual(ollamaRes.models.map((m) => m.id), ["qwen3:8b", "gemma3:12b"]);

	// Ollama fallback to /v1/models when /api/tags fails
	const ollamaFallback = await discoverProviderModels({
		baseUrl: "http://127.0.0.1:11434/v1",
		discoveryKind: "ollama",
		fetchImpl: async (url) => {
			if (url.endsWith("/api/tags")) return { ok: false, status: 404, json: async () => ({}) };
			assert.equal(url, "http://127.0.0.1:11434/v1/models");
			return { ok: true, status: 200, json: async () => ({ data: [{ id: "fallback-model" }] }) };
		},
	});
	assert.equal(ollamaFallback.ok, true);
	assert.deepEqual(ollamaFallback.models.map((m) => m.id), ["fallback-model"]);

	// Magpie rich metadata
	const magpieRes = await discoverProviderModels({
		baseUrl: "http://127.0.0.1:3425/v1",
		apiKey: "yoop",
		discoveryKind: "magpie",
		fetchImpl: async (url, init) => {
			assert.equal(url, "http://127.0.0.1:3425/v1/models");
			assert.equal(init.headers.Authorization, "Bearer yoop");
			return {
				ok: true,
				status: 200,
				json: async () => ({
					data: [
						{
							id: "zhipu/glm-5.3",
							name: "GLM 5.3",
							context_window: 200000,
							max_output_tokens: 16384,
							modalities: { input: ["text", "image"] },
							supported_reasoning_levels: ["low", "high"],
						},
					],
				}),
			};
		},
	});
	assert.equal(magpieRes.ok, true);
	assert.equal(magpieRes.models[0].id, "zhipu/glm-5.3");
	assert.equal(magpieRes.models[0].contextWindow, 200000);
	assert.equal(magpieRes.models[0].maxTokens, 16384);
	assert.equal(magpieRes.models[0].reasoning, true);
	assert.deepEqual(magpieRes.models[0].input, ["text", "image"]);

	// OpenAI-compatible
	const oaiRes = await discoverProviderModels({
		baseUrl: "https://api.siliconflow.cn/v1",
		apiKey: "sk-sf",
		discoveryKind: "openai",
		fetchImpl: async (url, init) => {
			assert.equal(url, "https://api.siliconflow.cn/v1/models");
			assert.equal(init.headers.Authorization, "Bearer sk-sf");
			return { ok: true, status: 200, json: async () => ({ data: [{ id: "deepseek-ai/DeepSeek-V4-Pro" }] }) };
		},
	});
	assert.equal(oaiRes.ok, true);
	assert.deepEqual(oaiRes.models.map((m) => m.id), ["deepseek-ai/DeepSeek-V4-Pro"]);

	// Gemini
	const gemRes = await discoverProviderModels({
		baseUrl: "https://generativelanguage.googleapis.com/v1beta",
		apiKey: "gk-123",
		discoveryKind: "gemini",
		fetchImpl: async (url) => {
			assert.ok(url.startsWith("https://generativelanguage.googleapis.com/v1beta/models?key=gk-123"));
			return {
				ok: true,
				status: 200,
				json: async () => ({
					models: [
						{ name: "models/gemini-3.8-flash", displayName: "Gemini 3.8 Flash", supportedGenerationMethods: ["generateContent"] },
						{ name: "models/text-embedding-004", supportedGenerationMethods: ["embedContent"] },
					],
				}),
			};
		},
	});
	assert.equal(gemRes.ok, true);
	assert.deepEqual(gemRes.models.map((m) => m.id), ["gemini-3.8-flash"]);

	// Network failure
	const errRes = await discoverProviderModels({
		baseUrl: "http://127.0.0.1:9999/v1",
		discoveryKind: "openai",
		fetchImpl: async () => {
			throw new Error("ECONNREFUSED");
		},
	});
	assert.equal(errRes.ok, false);
	assert.equal(errRes.models.length, 0);
	assert.ok(errRes.error.includes("ECONNREFUSED"));
});

test("runtime sync uses setRuntimeApiKey for pure builtins and registerProvider for custom/overrides", async () => {
	const calls = [];
	const mockRuntime = {
		getAvailable: async () => [],
		setRuntimeApiKey: async (id, key) => { calls.push(["setKey", id, key]); },
		removeRuntimeApiKey: async (id) => { calls.push(["rmKey", id]); },
		registerProvider: (id, cfg) => { calls.push(["reg", id, cfg]); },
		unregisterProvider: (id) => { calls.push(["unreg", id]); },
	};
	process.env.TEST_YOOP_DS_KEY = "sk-env-ds";

	const builtinEntry = {
		id: "deepseek",
		presetId: "deepseek-api",
		piBuiltinId: "deepseek",
		name: "DeepSeek",
		api: "openai-completions",
		baseUrl: "https://api.deepseek.com/v1",
		apiKey: "$TEST_YOOP_DS_KEY",
		enabled: true,
		models: [],
	};
	const customEntry = {
		id: "my-proxy",
		presetId: "custom",
		name: "My Proxy",
		api: "openai-completions",
		baseUrl: "http://127.0.0.1:8080/v1",
		apiKey: "sk-local",
		enabled: true,
		models: [{ id: "m1" }],
	};

	await applyConfiguredProvidersToRuntime(mockRuntime, [builtinEntry, customEntry]);
	assert.equal(calls[0][0], "setKey");
	assert.equal(calls[0][1], "deepseek");
	assert.equal(calls[0][2], "sk-env-ds");
	assert.equal(calls[1][0], "reg");
	assert.equal(calls[1][1], "my-proxy");

	await removeProviderFromRuntime(mockRuntime, builtinEntry);
	await removeProviderFromRuntime(mockRuntime, customEntry);
	assert.deepEqual(calls.slice(2), [["rmKey", "deepseek"], ["unreg", "my-proxy"]]);
	delete process.env.TEST_YOOP_DS_KEY;
});

test.after(() => {
	fs.rmSync(tmpHome, { recursive: true, force: true });
	fs.rmSync(tmpPiDir, { recursive: true, force: true });
});
