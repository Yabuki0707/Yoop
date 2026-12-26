import fs from "node:fs";
import path from "node:path";
import { loadTui, type PiContainer, type PiEditor, type PiModelRuntime, type PiTuiAltScreen, type PiTuiModule } from "../agent/pi-bridge.js";
import { retryLastTurn } from "../agent/retry.js";
import { createYoopModelRuntime, createYoopSession, pickInitialModel, type YoopSessionHandle } from "../agent/session.js";
import { SubagentManager } from "../agent/subagents.js";
import { t } from "../core/i18n.js";
import { loadGlobalSettings } from "../core/paths.js";
import { getPermissionMeta } from "../core/permissions.js";
import { initYoopProject, isYoopProject, loadProject } from "../core/project.js";
import { ensureDefaultPromptFiles, getModelSizeHint } from "../core/prompts.js";
import type { GlobalSettings, LanguageCode, LoadedProject, ModelRef, PermissionState, PermissionTier, PromptState } from "../core/types.js";
import { createYoopAskUiHandler } from "./ask/runner.js";
import { buildSlashAutocompleteItems, dispatchSlashCommand } from "./commands.js";
import { bindAppShortcuts } from "./ctrl-c.js";
import { buildMainLayout, makeScrollToEndIndicator, renderHeaderBanner } from "./layout.js";
import { pickOrCreateProject } from "./menus/project-menu.js";
import type { MenuContext } from "./menus/types.js";
import { OverlayManager } from "./overlays.js";
import { SessionStreamController } from "./session-events.js";
import { createStatusBarComponent } from "./status-bar.js";
import { SubagentPanelRenderer } from "./subagent-panel.js";
import { c, createMarkdownTheme, userMessageBg } from "./theme.js";
import { ToolCardController } from "./tool-cards.js";

function setTerminalTitle(title: string): void {
	if (process.stdout.isTTY) process.stdout.write(`\x1b]0;${title}\x07`);
}

export class YoopApp {
	private readonly initialProjectArg: string | null;
	private tuiLib: PiTuiModule | null = null;
	private tui: PiTuiAltScreen | null = null;
	private modelRuntime: PiModelRuntime | null = null;
	private availableModels: ModelRef[] = [];
	private piSettingsPath: string | null = null;
	private readonly globalSettings: GlobalSettings = loadGlobalSettings();
	private project: LoadedProject | null = null;
	private agentHandle: YoopSessionHandle | null = null;
	private isRunning = false;
	private isBusy = false;
	private statusText = "";
	private lastUserPrompt: string | null = null;
	private headerBox: PiContainer | null = null;
	private transcript: PiContainer | null = null;
	private editor: PiEditor | null = null;
	private overlays: OverlayManager | null = null;
	private toolCards: ToolCardController | null = null;
	private streamController: SessionStreamController | null = null;
	private subagentPanelRenderer: SubagentPanelRenderer | null = null;
	private readonly subagentManager: SubagentManager;

	constructor(options: { project?: string | null } = {}) {
		this.initialProjectArg = options.project ?? null;
		this.subagentManager = new SubagentManager({
			onChange: (records) => this.subagentPanelRenderer?.render(records),
		});
	}

	private getLang(): LanguageCode {
		return this.globalSettings.uiLanguage;
	}

	private t(key: string): string {
		return t(this.getLang(), key);
	}

	private permLabel(tier: PermissionTier): string {
		const key = `perm_${tier}`;
		const translated = this.t(key);
		return translated === key ? getPermissionMeta(tier).label : translated;
	}

	private refreshAutocomplete(): void {
		if (!this.tuiLib || !this.editor) return;
		const cmds = buildSlashAutocompleteItems((k) => this.t(k));
		this.editor.setAutocompleteProvider(new this.tuiLib.CombinedAutocompleteProvider(cmds, process.cwd()));
	}

	private getEffectivePromptState(): PromptState {
		const mainPromptId = this.project?.config.mainPrompt ?? this.globalSettings.defaultMainPrompt;
		const moduleIds = Array.isArray(this.project?.config.modules)
			? this.project.config.modules
			: this.globalSettings.defaultModules;
		const moduleOptions = this.project?.config.moduleOptions ?? {};
		const themeText =
			this.project?.themeFile && fs.existsSync(this.project.themeFile)
				? fs.readFileSync(this.project.themeFile, "utf8")
				: "";
		return {
			mainPromptId,
			moduleIds,
			moduleOptions,
			defaultCotLanguage: this.globalSettings.defaultCotLanguage,
			themeText,
		};
	}

	private getEffectivePermissionState(): PermissionState {
		return { tier: this.project?.config.permission ?? this.globalSettings.defaultPermission };
	}

	private buildMenuContext(): MenuContext {
		return {
			tuiLib: this.tuiLib!,
			overlays: this.overlays!,
			globalSettings: this.globalSettings,
			subagentManager: this.subagentManager,
			getProject: () => this.project,
			setProject: (p) => {
				this.project = p;
			},
			getAgentHandle: () => this.agentHandle,
			getModelRuntime: () => this.modelRuntime,
			getAvailableModels: () => this.availableModels,
			setAvailableModels: (models) => {
				this.availableModels = models;
			},
			getLang: () => this.getLang(),
			t: (key) => this.t(key),
			permLabel: (tier) => this.permLabel(tier),
			getEffectivePromptState: () => this.getEffectivePromptState(),
			getEffectivePermissionState: () => this.getEffectivePermissionState(),
			appendNotice: (msg, level) => this.appendNotice(msg, level),
			updateStatusBar: () => this.tui?.requestRender(),
			refreshAutocomplete: () => this.refreshAutocomplete(),
			renderHeader: () => this.renderHeader(),
		};
	}

	async init(): Promise<void> {
		ensureDefaultPromptFiles();
		const tuiLib = await loadTui();
		this.tuiLib = tuiLib;
		const terminal = new tuiLib.ProcessTerminal();
		const tui = new tuiLib.TuiAltScreen(terminal, true, undefined, {
			mouse: true,
			wheelScrollLines: "auto",
			copyOnSelect: true,
			scrollToEndIndicator: makeScrollToEndIndicator,
		});
		this.tui = tui;

		const statusBar = createStatusBarComponent(tuiLib, () => ({
			project: this.project,
			permissionTier: this.getEffectivePermissionState().tier,
			promptState: this.getEffectivePromptState(),
			model: this.agentHandle?.session.model,
			thinkingLevel: this.agentHandle?.session.thinkingLevel ?? "",
			statusText: this.statusText,
			isBusy: this.isBusy,
			t: (key) => this.t(key),
			permLabel: (tier) => this.permLabel(tier),
		}));

		const layout = buildMainLayout(tuiLib, tui, statusBar, (text) => {
			void this.handleSubmit(text);
		});
		this.headerBox = layout.headerBox;
		this.transcript = layout.transcript;
		this.editor = layout.editor;
		this.subagentPanelRenderer = new SubagentPanelRenderer(tuiLib, tui, layout.subagentContainer);
		this.refreshAutocomplete();

		this.overlays = new OverlayManager({
			tuiLib,
			tui,
			terminal,
			mainEditor: this.editor,
			isRunning: () => this.isRunning,
			t: (key) => this.t(key),
			getExternalEditor: () => this.globalSettings.externalEditor,
			appendNotice: (msg, level) => this.appendNotice(msg, level),
		});

		this.toolCards = new ToolCardController(tuiLib, tui, this.transcript, () => this.project?.root ?? null);
		this.streamController = new SessionStreamController(
			tuiLib,
			tui,
			this.transcript,
			this.toolCards,
			(k) => this.t(k),
			(text) => {
				this.statusText = text;
			},
			(msg, level) => this.appendNotice(msg, level),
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
			this.piSettingsPath = rt.piSettingsPath;
			this.availableModels = [...(await this.modelRuntime.getAvailable())];
		} catch (err) {
			this.appendNotice(`模型运行时加载失败：${err instanceof Error ? err.message : String(err)}`, "err");
		}

		const bound = await this.ensureProjectBound();
		if (!bound || !this.project) return this.quit();
		await this.startSessionForProject(this.project);
	}

	private bindGlobalShortcuts(tuiLib: PiTuiModule, tui: PiTuiAltScreen): void {
		bindAppShortcuts(tuiLib, tui, {
			hasActiveOverlay: () => Boolean(this.overlays?.hasActiveOverlay()),
			isBusy: () => this.isBusy,
			hasRunningSubagents: () => this.subagentManager.hasRunning(),
			getEditor: () => this.editor,
			getStatusText: () => this.statusText,
			setStatusText: (text) => {
				this.statusText = text;
			},
			onAbort: () => {
				this.subagentManager.abortAll();
				this.agentHandle?.session.abortRetry?.();
				if (this.agentHandle) void this.agentHandle.session.abort();
				this.appendNotice(this.t("interrupted"), "warn");
			},
			onToggleTools: () => this.toolCards?.toggleExpandedAll(),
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

	private appendUserMessage(text: string): void {
		if (!this.transcript || !this.tuiLib || !this.tui) return;
		this.transcript.addChild(new this.tuiLib.Spacer(1));
		this.transcript.addChild(
			new this.tuiLib.Markdown(text, 1, 1, createMarkdownTheme(), {
				color: (s) => c.userText(s),
				bgColor: userMessageBg,
			}),
		);
		this.tui.requestRender();
	}

	private async ensureProjectBound(): Promise<boolean> {
		if (this.initialProjectArg) {
			const target = path.resolve(this.initialProjectArg);
			if (!isYoopProject(target)) {
				initYoopProject(target, { permission: this.globalSettings.defaultPermission });
			}
			this.project = loadProject(target);
			return Boolean(this.project);
		}
		return await pickOrCreateProject(this.buildMenuContext(), { mandatory: true });
	}

	private async startSessionForProject(project: LoadedProject): Promise<void> {
		if (this.agentHandle) {
			this.agentHandle.session.dispose();
			this.agentHandle = null;
		}
		this.transcript?.clear();
		this.toolCards?.clear();
		this.streamController?.reset();
		this.renderHeader();

		const model = pickInitialModel(this.availableModels, this.globalSettings, this.piSettingsPath);
		if (!model) this.appendNotice(this.t("noModelsFound"), "err");

		if (this.modelRuntime && this.overlays) {
			const askUiHandler = this.tuiLib && this.tui
				? createYoopAskUiHandler(this.overlays, this.tuiLib, this.tui, () => this.getLang())
				: undefined;
			this.agentHandle = await createYoopSession({
				project,
				getPromptState: () => this.getEffectivePromptState(),
				getPermissionState: () => this.getEffectivePermissionState(),
				onConfirmWrite: async ({ toolName, summary }) => {
					const title = toolName.toLowerCase() === "bash" ? "允许执行" : this.t("allowEdit");
					return await this.overlays!.confirmDialog(title, summary);
				},
				subagentManager: this.subagentManager,
				askUiHandler,
				onFingerprintEvent: ({ type, path: filePath }) => {
					const label = type === "STALE" ? this.t("staleWarn") : this.t("unreadWarn");
					this.appendNotice(`[${label}] ${path.basename(filePath)} — ${this.t("rereadHint")}`, "warn");
				},
				onBanWordsWarning: ({ path: filePath, hits }) => {
					this.appendNotice(`[${this.t("banWordWarnNotice")}] ${path.basename(filePath)}: ${hits.join("、")}`, "warn");
				},
				modelRuntime: this.modelRuntime,
				model,
				thinkingLevel: this.globalSettings.defaultThinkingLevel,
			});
			this.agentHandle.session.subscribe((event) => this.streamController?.handleEvent(event));
		}

		setTerminalTitle(`Yoop · ${project.config.name || path.basename(project.root)}`);
		this.appendNotice(`${project.config.name || path.basename(project.root)}  ${c.subtle(project.root)}`, "ok");
		const sizeHint = getModelSizeHint(this.agentHandle?.session.model);
		if (sizeHint) this.appendNotice(sizeHint, "warn");
		this.tui?.requestRender();
	}

	private async runBusy(task: () => Promise<void>): Promise<void> {
		this.isBusy = true;
		this.tui?.requestRender();
		try {
			await task();
		} catch (err) {
			const msg = err instanceof Error ? err.message : String(err);
			this.streamController?.renderErrorCard(msg);
		} finally {
			this.isBusy = false;
			this.statusText = "";
			this.streamController?.reset();
			this.tui?.requestRender();
		}
	}

	private async handleRetry(): Promise<void> {
		if (this.isBusy) return this.appendNotice(this.t("generating"), "warn");
		if (!this.agentHandle) return this.appendNotice(this.t("modelNotReady"), "err");
		this.statusText = "重试中…";
		await this.runBusy(async () => {
			const res = await retryLastTurn(this.agentHandle!.session, this.lastUserPrompt);
			if (!res.ok) this.appendNotice(res.reason ?? "无可重试的请求", "warn");
		});
	}

	private async handleSubmit(rawText: string): Promise<void> {
		const text = rawText.trim();
		if (!text) return;
		if (text.startsWith("/")) {
			await dispatchSlashCommand(text, this.buildMenuContext(), {
				onQuit: () => this.quit(),
				onRestartProject: async () => {
					if (this.project) await this.startSessionForProject(this.project);
				},
				onRetry: () => this.handleRetry(),
			});
			return;
		}
		if (this.isBusy) return this.appendNotice(this.t("generating"), "warn");
		if (!this.agentHandle) return this.appendNotice(this.t("modelNotReady"), "err");

		this.lastUserPrompt = text;
		this.editor?.addToHistory(text);
		this.appendUserMessage(text);
		await this.runBusy(() => this.agentHandle!.session.prompt(text));
	}

	quit(): void {
		this.subagentManager.abortAll();
		if (this.agentHandle) {
			try { this.agentHandle.session.dispose(); } catch { /* ignore */ }
			this.agentHandle = null;
		}
		if (this.tui && this.isRunning) {
			this.isRunning = false;
			try { this.tui.stop(); } catch { /* ignore */ }
		}
		process.exit(0);
	}
}
