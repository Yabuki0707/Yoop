import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(".");
const piBridgeUrl = pathToFileURL(fileURLToPath(new URL("../dist/agent/pi-bridge.js", import.meta.url))).href;

function findPiTuiTypes(piDir) {
	const candidates = [
		path.join(piDir, "node_modules", "@earendil-works", "pi-tui", "dist", "index.d.ts"),
		path.resolve(piDir, "..", "pi-tui", "dist", "index.d.ts"),
		path.resolve(piDir, "..", "..", "@earendil-works", "pi-tui", "dist", "index.d.ts"),
	];
	for (const candidate of candidates) {
		if (fs.existsSync(candidate)) return candidate;
	}
	throw new Error(`未找到 @earendil-works/pi-tui 类型声明（已尝试：${candidates.join("; ")}）`);
}

const PROBE_SOURCE = `import type {
	PiAgentSession,
	PiEditor,
	PiModelRuntime,
	PiSessionEvent,
	PiSessionManager,
	PiTuiModule,
} from "__PI_BRIDGE__";
import {
	DefaultResourceLoader,
	SettingsManager,
	type AgentSession,
	type AgentSessionEvent,
	type ExtensionAPI,
	type ModelRuntime,
	type SessionManager,
} from "@earendil-works/pi-coding-agent";
import type * as Tui from "@earendil-works/pi-tui";

type Assert<T extends true> = T;
type Extends<A, B> = [A] extends [B] ? true : false;
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

// Real Pi 1.5.x declarations must satisfy Yoop's runtime views, except the documented narrowings:
// - setModel: Yoop passes runtime Pi Model objects typed as ModelRef
// - completeSimple: Yoop's minimal ModelRef/context view
// - TuiAltScreen/Editor constructors: Yoop constructs ProcessTerminal from the same module
type OkSession = Assert<Extends<DistributiveOmit<AgentSession, "setModel">, Omit<PiAgentSession, "setModel">>>;
type OkRuntime = Assert<Extends<Omit<ModelRuntime, "completeSimple">, Omit<PiModelRuntime, "completeSimple">>>;
type OkManager = Assert<Extends<SessionManager, PiSessionManager>>;
type OkEvent = Assert<Extends<AgentSessionEvent, PiSessionEvent>>;
type OkTui = Assert<Extends<Omit<typeof Tui, "TuiAltScreen" | "Editor">, Omit<PiTuiModule, "TuiAltScreen" | "Editor">>>;
type OkEditor = Assert<Extends<InstanceType<typeof Tui.Editor>, PiEditor>>;

// Yoop's real call shapes against Pi declarations
declare const api: ExtensionAPI;
api.on("before_agent_start", async () => ({ systemPrompt: "x" }));
api.on("tool_call", async (event) => ({ block: true, reason: String(event.toolName) }));
api.on("tool_result", async (event) => ({ content: [{ type: "text", text: String(event.toolName) }] }));
new DefaultResourceLoader({
	cwd: "/tmp",
	agentDir: "/tmp",
	noExtensions: true,
	noSkills: true,
	noPromptTemplates: true,
	noThemes: true,
	settingsManager: SettingsManager.inMemory({}),
	extensionFactories: [
		(pi) => {
			pi.on("before_agent_start", async () => ({ systemPrompt: "x" }));
		},
	],
	systemPromptOverride: () => "x",
	appendSystemPromptOverride: () => [],
});
declare const rt: ModelRuntime;
async function runtimeUsage() {
	const models = await rt.getAvailable();
	const first = models[0];
	if (first) {
		await rt.completeSimple(
			first,
			{
				systemPrompt: "x",
				messages: [{ role: "user", content: [{ type: "text", text: "y" }], timestamp: 1 }],
			},
			{ maxTokens: 16 },
		);
	}
	await rt.setRuntimeApiKey("p", "k");
	await rt.removeRuntimeApiKey("p");
}
declare const session: AgentSession;
async function sessionUsage() {
	session.subscribe((event) => {
		if (event.type === "tool_execution_end") void event.result;
	});
	await session.prompt("x");
	await session.abort();
	session.abortRetry();
	session.setActiveToolsByName(["read"]);
	session.getLastAssistantText();
	session.getContextUsage();
	session.compact();
	session.getUserMessagesForForking();
	session.agent.continue();
	session.sessionManager.appendContextEdit("id", null);
}
export type Checks = [OkSession, OkRuntime, OkManager, OkEvent, OkTui, OkEditor];
void runtimeUsage;
void sessionUsage;
`;

test("Yoop's hand-written Pi types stay compatible with the installed Pi package declarations", async () => {
	const bridge = await import(piBridgeUrl);
	const piDir = bridge.resolvePiDir();
	const piTypes = path.join(piDir, "dist", "index.d.ts");
	assert.equal(fs.existsSync(piTypes), true, `missing Pi declarations: ${piTypes}`);
	const piTuiTypes = findPiTuiTypes(piDir);
	const bridgeDist = path.join(ROOT, "dist", "agent", "pi-bridge.js");
	let tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-pi-types-"));
	let rel = path.relative(tmpDir, bridgeDist).replace(/\\/g, "/");
	if (!rel.startsWith(".")) {
		// Different drive on Windows: fall back to a temp folder inside the repo.
		fs.rmSync(tmpDir, { recursive: true, force: true });
		tmpDir = fs.mkdtempSync(path.join(ROOT, ".pi-types-probe-"));
		rel = path.relative(tmpDir, bridgeDist).replace(/\\/g, "/");
	}
	try {
		fs.writeFileSync(path.join(tmpDir, "probe.ts"), PROBE_SOURCE.replace("__PI_BRIDGE__", `./${rel}`), "utf8");
		const tsconfig = {
			compilerOptions: {
				target: "ES2024",
				module: "NodeNext",
				moduleResolution: "NodeNext",
				strict: true,
				noUncheckedIndexedAccess: true,
				exactOptionalPropertyTypes: true,
				skipLibCheck: true,
				noEmit: true,
				types: [],
				paths: {
					"@earendil-works/pi-coding-agent": [piTypes.replace(/\\/g, "/")],
					"@earendil-works/pi-tui": [piTuiTypes.replace(/\\/g, "/")],
				},
			},
			include: ["probe.ts"],
		};
		fs.writeFileSync(path.join(tmpDir, "tsconfig.json"), JSON.stringify(tsconfig, null, 2), "utf8");
		const tsc = path.join(ROOT, "node_modules", "typescript", "bin", "tsc");
		try {
			execFileSync(process.execPath, [tsc, "-p", path.join(tmpDir, "tsconfig.json")], {
				encoding: "utf8",
				stdio: ["ignore", "pipe", "pipe"],
			});
		} catch (err) {
			const detail = `${err.stdout ?? ""}\n${err.stderr ?? ""}`.trim();
			assert.fail(`Pi 类型兼容检查失败（已安装 Pi：${bridge.resolvePiDir()}）：\n${detail}`);
		}
	} finally {
		fs.rmSync(tmpDir, { recursive: true, force: true });
	}
});
