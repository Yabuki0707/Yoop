import path from "node:path";
import { loadTui, type PiContainer, type PiEditor, type PiModelRuntime, type PiTuiAltScreen, type PiTuiModule } from "../agent/pi-bridge.js";
import { extractTranscriptMessages } from "../agent/session-history.js";
import { createYoopModelRuntime, pickInitialModel, type YoopSessionHandle } from "../agent/session.js";
import { SubagentManager } from "../agent/subagents.js";
import { ensureDefaultHookScripts } from "../core/hook-presets.js";
import { t, type I18nKey, type TranslateVars } from "../core/i18n.js";
import { resolveFallbackModel } from "../core/model-slots.js";
import { loadGlobalSettings, preloadUserSpecialDirs } from "../core/paths.js";
import { initYoopProject, isYoopProject, loadProject } from "../core/project.js";
import { ensureDefaultPromptFiles, getModelSizeHint, collectConfigWarnings } from "../core/prompts.js";
import { takeSeedPreservedFiles } from "../core/seed.js";
import { ensureDefaultSkills } from "../core/skills.js";
import type { GlobalSettings, LanguageCode, LoadedProject, MailboxMessage, ModelRef, PermissionState, PermissionTier, PromptState } from "../core/types.js";
import { createYoopAutocompleteProvider } from "./autocomplete.js";
import { buildSlashAutocompleteItems, dispatchSlashCommand } from "./commands.js";
import { bindAppShortcuts } from "./ctrl-c.js";
import {
	appendUserMessageToTranscript,
	buildMainLayout,
	makeScrollToEndIndicator,
	renderHeaderBanner,
	replayTranscriptEntries,
} from "./layout.js";
import { MailboxWatcher } from "./mailbox-watcher.js";
import { pickOrCreateProject } from "./menus/project-menu.js";
import type { MenuContext } from "./menus/types.js";
import { OverlayManager } from "./overlays.js";
import { executeCompactAction, executeRetryAction, openConfiguredYoopSession, readEffectivePromptState, replaySessionAfterBranch, showAndCopyAgentPrompt, stopActiveSessionWork } from "./session-actions.js";
import { emitSessionLifecycleHook, ensureProjectHooksTrusted } from "./session-hooks.js";
import { PromptStateCache } from "./prompt-state-cache.js";
import { SessionStreamController } from "./session-events.js";
import { createStatusBarComponent } from "./status-bar.js";
import { SubagentPanelRenderer } from "./subagent-panel.js";
import { c } from "./theme.js";
import { cycleAndSaveThinkingDisplay, executeThinkCleanAction, runPromptWithOptionalAutoClean } from "./think-clean-action.js";
import { ThinkingBlockController } from "./thinking-block.js";
import { ToolCardController } from "./tool-cards.js";

function setTerminalTitle(title: string): void {
	if (process.stdout.isTTY) process.stdout.write(`\x1b]0;${title}\x07`);
}

export class YoopApp {
	private readonly initialProjectArg: string | null;
	private readonly initialSessionFile: string | null;
	private readonly initialPrompt: string | null;
	private readonly mailboxWatcher: MailboxWatcher;
	private tuiLib: PiTuiModule | null = null;
	private tui: PiTuiAltScreen | null = null;
	private modelRuntime: PiModelRuntime | null = null;
	private availableModels: ModelRef[] = [];
	private readonly globalSettings: GlobalSettings = loadGlobalSettings();
	private project: LoadedProject | null = null;
	private sessionProjectRoot: string | null = null;
	private readonly promptStateCache = new PromptStateCache(() => this.project, () => this.globalSettings);
	private agentHandle: YoopSessionHandle | null = null;
	private isRunning = false;
	private isBusy = false;
	private statusText = "";
	private activeTaskAbort: AbortController | null = null;
	private activeTask: Promise<void> | null = null;
	private skipAutoClean = false;
	private headerBox: PiContainer | null = null;
	private transcript: PiContainer | null = null;
	private editor: PiEditor | null = null;
	private overlays: OverlayManager | null = null;
	private toolCards: ToolCardController | null = null;
	private thinkingBlocks: ThinkingBlockController | null = null;
	private streamController: SessionStreamController | null = null;
	private subagentPanelRenderer: SubagentPanelRenderer | null = null;
	private readonly subagentManager: SubagentManager;

	constructor(options: { project?: string | null; sessionFile?: string | null; initialPrompt?: string | null } = {}) {
		this.initialProjectArg = options.project ?? null;
		this.initialSessionFile = options.sessionFile ?? null;
		this.initialPrompt = options.initialPrompt ?? null;
		this.subagentManager = new SubagentManager({ onChange: (records) => this.subagentPanelRenderer?.render(records) });
		this.mailboxWatcher = new MailboxWatcher({
			isBusy: () => this.isBusy, confirmDelivery: (messages, combined) => this.confirmIncomingMailbox(messages, combined),
			onDeliver: (_msgs, prompt) => { void this.sendUserPrompt(prompt); }, onNotice: (msg, level) => this.appendNotice(msg, level),
			t: (k, v) => this.t(k, v),
		});
	}

	private async confirmIncomingMailbox(messages: MailboxMessage[], combined: string): Promise<boolean> {
		if (!this.overlays) return false;
		const senders = [...new Set(messages.map((m) => m.fromSessionId))].join(this.t("listSep"));
		return await this.overlays.confirmDialog(this.t("mailboxConfirmTitle", { senders }), combined);
	}

	private getLang(): LanguageCode {
		return this.globalSettings.uiLanguage;
	}

	private t(key: I18nKey, vars?: TranslateVars): string {
		return t(this.getLang(), key, vars);
	}

	private permLabel(tier: PermissionTier): string {
		return this.t(`perm_${tier}`);
	}

	private refreshAutocomplete(): void {
		if (!this.tuiLib || !this.editor) return;
		const cmds = buildSlashAutocompleteItems((k, v) => this.t(k, v));
		this.editor.setAutocompleteProvider(
			createYoopAutocompleteProvider(this.tuiLib, cmds, () => this.project?.root ?? process.cwd()),
		);
	}

	private getEffectivePromptState(): PromptState {
		return this.promptStateCache.get().state;
	}

	private getEffectivePermissionState(): PermissionState {
		return { tier: this.globalSettings.defaultPermission };
	}

	private buildMenuContext(): MenuContext {
		return {
			tuiLib: this.tuiLib!, overlays: this.overlays!, globalSettings: this.globalSettings, subagentManager: this.subagentManager,
			getProject: () => this.project, setProject: (p) => { this.project = p; this.promptStateCache.invalidate(); },
			getAgentHandle: () => this.agentHandle, getModelRuntime: () => this.modelRuntime,
			getAvailableModels: () => this.availableModels, setAvailableModels: (models) => { this.availableModels = models; },
			getLang: () => this.getLang(), t: (key, vars) => this.t(key, vars), permLabel: (tier) => this.permLabel(tier),
			getEffectivePromptState: () => this.getEffectivePromptState(),
			getEffectivePermissionState: () => this.getEffectivePermissionState(),
			appendNotice: (msg, level) => this.appendNotice(msg, level),
			updateStatusBar: () => { this.promptStateCache.invalidate(); this.tui?.requestRender(); },
			refreshAutocomplete: () => this.refreshAutocomplete(), renderHeader: () => this.renderHeader(),
			applyThinkingDisplay: (mode) => this.thinkingBlocks?.applyGlobalMode(mode),
		};
	}

	async init(): Promise<void> {
		void preloadUserSpecialDirs();
		ensureDefaultPromptFiles();
		ensureDefaultSkills();
		ensureDefaultHookScripts();
		const seedPreserved = takeSeedPreservedFiles();
		const tuiLib = await loadTui();
		this.tuiLib = tuiLib;
		const terminal = new tuiLib.ProcessTerminal();
		const tui = new tuiLib.TuiAltScreen(terminal, true, undefined, {
			mouse: true, wheelScrollLines: "auto", copyOnSelect: true, scrollToEndIndicator: makeScrollToEndIndicator(this.getLang()),
		});
		this.tui = tui;

		const statusBar = createStatusBarComponent(tuiLib, () => {
			const snap = this.promptStateCache.get();
			return { project: this.project, sessionId: this.agentHandle?.sessionId, permissionTier: this.getEffectivePermissionState().tier,
				promptState: snap.state, mainPromptLabel: snap.mainPromptLabel, model: this.agentHandle?.session.model,
				thinkingLevel: this.agentHandle?.session.thinkingLevel ?? "", contextUsage: this.agentHandle?.session.getContextUsage?.(),
				statusText: this.statusText, isBusy: this.isBusy, t: (key, vars) => this.t(key, vars), permLabel: (tier) => this.permLabel(tier) };
		});

		const layout = buildMainLayout(tuiLib, tui, statusBar, (text) => {
			void this.handleSubmit(text);
		});
		this.headerBox = layout.headerBox; this.transcript = layout.transcript; this.editor = layout.editor;
		this.subagentPanelRenderer = new SubagentPanelRenderer(tuiLib, tui, layout.subagentContainer, (k, v) => this.t(k, v));
		this.refreshAutocomplete();

		this.overlays = new OverlayManager({
			tuiLib, tui, terminal, mainEditor: this.editor, promptDock: layout.promptContainer, isRunning: () => this.isRunning,
			t: (key, vars) => this.t(key, vars), getExternalEditor: () => this.globalSettings.externalEditor, appendNotice: (msg, level) => this.appendNotice(msg, level),
		});
		if (seedPreserved.length > 0) {
			this.appendNotice(this.t("seedUpgradedNotice", { files: seedPreserved.join(this.t("listSep")) }), "warn");
		}
		for (const warning of collectConfigWarnings()) this.appendNotice(warning, "warn");

		this.toolCards = new ToolCardController(tuiLib, tui, this.transcript, () => this.project?.root ?? null, (k, v) => this.t(k, v));
		this.thinkingBlocks = new ThinkingBlockController(tuiLib, tui, this.transcript, () => this.globalSettings.thinkingDisplay ?? "collapsed", (k, v) => this.t(k, v));
		this.streamController = new SessionStreamController(
			tuiLib, tui, this.transcript, this.toolCards, (k, v) => this.t(k, v),
			(text) => { this.statusText = text; }, (msg, level) => this.appendNotice(msg, level),
			() => { this.skipAutoClean = true; },
			() => Boolean(resolveFallbackModel(this.availableModels, this.globalSettings)),
			this.thinkingBlocks,
		);

		this.bindGlobalShortcuts(tuiLib, tui);
		this.renderHeader();
		tui.setFocus(this.editor);
		tui.start();
		this.isRunning = true;
		setTerminalTitle("Yoop");

		try {
			const rt = await createYoopModelRuntime();
			this.modelRuntime = rt.modelRuntime;
			for (const warning of rt.warnings) this.appendNotice(this.t("modelConfigWarning", { warning }), "warn");
			this.availableModels = [...(await this.modelRuntime.getAvailable())];
		} catch (err) {
			this.appendNotice(this.t("modelRuntimeLoadFailed", { error: err instanceof Error ? err.message : String(err) }), "err");
		}

		const bound = await this.ensureProjectBound();
		if (!bound || !this.project) return this.quit();
		await this.startSessionForProject(this.project, this.initialSessionFile ?? undefined);
		if (this.initialPrompt) await this.sendUserPrompt(this.initialPrompt);
	}

	private bindGlobalShortcuts(tuiLib: PiTuiModule, tui: PiTuiAltScreen): void {
		bindAppShortcuts(tuiLib, tui, {
			hasActiveOverlay: () => Boolean(this.overlays?.hasActiveOverlay()),
			isBusy: () => this.isBusy,
			hasRunningSubagents: () => this.subagentManager.hasRunning(),
			getEditor: () => this.editor,
			onAbort: () => {
				this.skipAutoClean = true;
				this.activeTaskAbort?.abort();
				this.subagentManager.abortAll();
				this.agentHandle?.session.abortRetry?.();
				if (this.agentHandle) void this.agentHandle.session.abort();
				this.appendNotice(this.t("interrupted"), "warn");
			},
			onToggleTools: () => this.toolCards?.toggleExpandedAll(),
			onToggleThinking: () => cycleAndSaveThinkingDisplay(this.globalSettings, this.thinkingBlocks, (k, v) => this.t(k, v), (m, l) => this.appendNotice(m, l)),
			onQuit: () => this.quit(),
		});
	}

	private renderHeader(): void {
		if (!this.headerBox || !this.tuiLib || !this.tui) return;
		renderHeaderBanner(this.tuiLib, this.tui, this.headerBox, this.t("tagline"), this.t("headerHint"));
	}

	private appendNotice(msg: string, level: "info" | "ok" | "warn" | "err" = "info"): void {
		if (!this.transcript || !this.tuiLib || !this.tui) return;
		const color = level === "err" ? c.err : level === "warn" ? c.warn : level === "ok" ? c.ok : c.muted;
		this.transcript.addChild(new this.tuiLib.Text(color(`› ${msg}`), 1, 0));
		this.tui.requestRender();
	}

	private async ensureProjectBound(): Promise<boolean> {
		if (this.initialProjectArg) {
			const target = path.resolve(this.initialProjectArg);
			if (!isYoopProject(target)) {
				initYoopProject(target);
			}
			this.project = loadProject(target);
			this.promptStateCache.invalidate();
			return Boolean(this.project);
		}
		return await pickOrCreateProject(this.buildMenuContext(), { mandatory: true });
	}

	private emitLifecycleHook(event: "session_start" | "turn_end" | "session_end"): void {
		emitSessionLifecycleHook({ event, projectRoot: this.sessionProjectRoot, sessionId: this.agentHandle?.sessionId ?? null, permissionTier: this.getEffectivePermissionState().tier, appendNotice: (msg, level) => this.appendNotice(msg, level) });
	}

	private async startSessionForProject(project: LoadedProject, sessionFile?: string): Promise<void> {
		this.mailboxWatcher.stop();
		await stopActiveSessionWork({ activeTaskAbort: this.activeTaskAbort, session: this.agentHandle?.session ?? null, subagentManager: this.subagentManager, activeTask: this.activeTask });
		await ensureProjectHooksTrusted(project, this.overlays, (key, vars) => this.t(key, vars), (msg, level) => this.appendNotice(msg, level));
		this.promptStateCache.invalidate();
		if (this.agentHandle) { this.emitLifecycleHook("session_end"); this.agentHandle.session.dispose(); this.agentHandle = null; }
		this.sessionProjectRoot = project.root;
		this.transcript?.clear(); this.toolCards?.clear(); this.thinkingBlocks?.clear(); this.streamController?.reset();
		this.renderHeader(); this.refreshAutocomplete();
		const model = pickInitialModel(this.availableModels, this.globalSettings);
		if (!model) this.appendNotice(this.t("noModelsFound"), "err");
		if (this.modelRuntime && this.overlays) {
			const sessionProject = project;
			this.agentHandle = await openConfiguredYoopSession({
				project, sessionFile, modelRuntime: this.modelRuntime, model,
				getAvailableModels: () => this.availableModels, globalSettings: this.globalSettings,
				subagentManager: this.subagentManager, overlays: this.overlays, tuiLib: this.tuiLib, tui: this.tui,
				getLang: () => this.getLang(), t: (k, v) => this.t(k, v),
				getPromptState: () => readEffectivePromptState(sessionProject, this.globalSettings), getPermissionState: () => this.getEffectivePermissionState(),
				getCurrentMainModel: () => this.agentHandle?.session.model, appendNotice: (m, l) => this.appendNotice(m, l),
			});
			this.agentHandle.session.subscribe((event) => this.streamController?.handleEvent(event));
			this.mailboxWatcher.start({ sessionId: this.agentHandle.sessionId, projectRoot: project.root, projectName: project.config.name || path.basename(project.root), sessionFile: this.agentHandle.session.sessionFile });
			this.emitLifecycleHook("session_start");
		}
		const sid = this.agentHandle?.sessionId ? `  ${c.accent(this.agentHandle.sessionId)}` : "";
		setTerminalTitle(`Yoop · ${project.config.name || path.basename(project.root)}`);
		this.appendNotice(`${project.config.name || path.basename(project.root)}${sid}  ${c.subtle(project.root)}`, "ok");
		if (sessionFile && this.agentHandle && this.tuiLib && this.tui && this.transcript) {
			const entries = extractTranscriptMessages(this.agentHandle.session.messages);
			replayTranscriptEntries(this.tuiLib, this.tui, this.transcript, entries, this.thinkingBlocks);
			this.appendNotice(this.t("historyRestored", { count: entries.length }), "info");
		}
		const sizeHint = getModelSizeHint(this.agentHandle?.session.model);
		if (sizeHint) this.appendNotice(sizeHint, "warn");
		this.tui?.requestRender();
	}

	private async runBusy(task: () => Promise<void>): Promise<void> {
		this.isBusy = true; this.mailboxWatcher.setBusy(true); this.tui?.requestRender();
		const running = (async () => {
			try { await task(); } catch (err) { this.streamController?.renderErrorCard(err instanceof Error ? err.message : String(err)); }
			finally { this.isBusy = false; this.statusText = ""; this.streamController?.reset(); this.tui?.requestRender(); this.mailboxWatcher.setBusy(false); }
		})();
		this.activeTask = running;
		try { await running; } finally { if (this.activeTask === running) this.activeTask = null; }
	}

	private async handleRetry(useFallback: boolean): Promise<void> {
		const session = this.requireReadySession();
		if (!session) return;
		await executeRetryAction({ session, useFallback, availableModels: this.availableModels, globalSettings: this.globalSettings, t: (k, v) => this.t(k, v), setStatusText: (s) => { this.statusText = s; }, appendNotice: (m, l) => this.appendNotice(m, l), runBusy: (fn) => this.runBusy(fn) });
	}

	private requireReadySession() {
		if (this.isBusy || !this.agentHandle) { this.appendNotice(this.t(this.isBusy ? "generating" : "modelNotReady"), this.isBusy ? "warn" : "err"); return null; }
		return this.agentHandle.session;
	}

	private async handleCompact(extra: string): Promise<void> {
		const session = this.requireReadySession();
		if (session) await executeCompactAction({ session, extra, t: (k, v) => this.t(k, v), setStatusText: (s) => { this.statusText = s; }, appendNotice: (m, l) => this.appendNotice(m, l), runBusy: (fn) => this.runBusy(fn) });
	}

	private async handleThinkClean(rawArgs: string): Promise<void> {
		const session = this.requireReadySession();
		if (session) await executeThinkCleanAction({ session, modelRuntime: this.modelRuntime, rawArgs, promptState: this.getEffectivePromptState(), thinkingBlocks: this.thinkingBlocks, t: (k, v) => this.t(k, v), setStatusText: (s) => { this.statusText = s; }, setAbortController: (ac) => { this.activeTaskAbort = ac; }, appendNotice: (m, l) => this.appendNotice(m, l), runBusy: (fn) => this.runBusy(fn) });
	}

	private async sendUserPrompt(text: string): Promise<void> {
		const session = this.requireReadySession();
		if (!session) return;
		this.skipAutoClean = false; this.editor?.addToHistory(text); this.promptStateCache.invalidate();
		if (this.transcript && this.tuiLib && this.tui) appendUserMessageToTranscript(this.tuiLib, this.tui, this.transcript, text);
		await this.runBusy(() => runPromptWithOptionalAutoClean({
			text, session, modelRuntime: this.modelRuntime,
			autoClean: Boolean(this.globalSettings.autoCleanThinking), shouldSkipAutoClean: () => this.skipAutoClean,
			getPromptState: () => this.getEffectivePromptState(), thinkingBlocks: this.thinkingBlocks,
			t: (k, v) => this.t(k, v),
			setStatusText: (s) => { this.statusText = s; }, setAbortController: (ac) => { this.activeTaskAbort = ac; },
			appendNotice: (m, l) => this.appendNotice(m, l),
		}));
		this.emitLifecycleHook("turn_end");
	}

	private async handleSubmit(rawText: string): Promise<void> {
		const text = rawText.trim();
		if (!text) return;
		try {
			if (text.startsWith("/")) {
				await dispatchSlashCommand(text, this.buildMenuContext(), {
					onQuit: () => this.quit(),
					onRestartProject: async (file) => { if (this.project) await this.startSessionForProject(this.project, file); },
					onRetry: (fb) => this.handleRetry(fb), onCompact: (extra) => this.handleCompact(extra), onThinkClean: (args) => this.handleThinkClean(args),
					onSendPrompt: (promptText) => this.sendUserPrompt(promptText),
					onAgentPrompt: (content) => { if (this.transcript && this.tuiLib && this.tui) showAndCopyAgentPrompt(this.tuiLib, this.tui, this.transcript, content, (k, v) => this.t(k, v), (m, l) => this.appendNotice(m, l)); },
					onAfterBranch: (editorText) => {
						if (this.transcript && this.tuiLib && this.tui) replaySessionAfterBranch({ tuiLib: this.tuiLib, tui: this.tui, transcript: this.transcript, toolCards: this.toolCards, thinkingBlocks: this.thinkingBlocks, editor: this.editor, session: this.agentHandle?.session, editorText });
					},
				});
				return;
			}
			await this.sendUserPrompt(text);
		} catch (err) {
			this.appendNotice(this.t("operationFailed", { error: err instanceof Error ? err.message : String(err) }), "err");
		}
	}

	quit(): void {
		this.mailboxWatcher.stop(); this.subagentManager.abortAll(); this.emitLifecycleHook("session_end");
		if (this.agentHandle) { try { this.agentHandle.session.dispose(); } catch { /* ignore */ } this.agentHandle = null; }
		if (this.tui && this.isRunning) { this.isRunning = false; try { this.tui.stop(); } catch { /* ignore */ } }
		process.exit(0);
	}
}
