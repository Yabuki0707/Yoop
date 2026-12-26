import fs from "node:fs";
import path from "node:path";
import { loadTui } from "./pi-bridge.mjs";
import {
	getYoopPaths,
	loadGlobalSettings,
	loadRecentProjects,
	resolveUserSpecialDir,
	saveGlobalSettings,
} from "./paths.mjs";
import {
	getProjectThemeFile,
	initYoopProject,
	isYoopProject,
	loadProject,
	saveProjectConfig,
	saveProjectTheme,
} from "./project.mjs";
import {
	composeSystemPrompt,
	ensureDefaultPromptFiles,
	getBanWordsConfig,
	getModelSizeHint,
	listMainPrompts,
	listPromptModules,
	readModuleDetail,
	readTastePrompt,
	resolveEffectiveBanWords,
	saveRawModuleJson,
	saveTastePrompt,
} from "./prompts.mjs";
import { getLanguageMeta, LANGUAGES, t } from "./i18n.mjs";
import { getPermissionMeta, PERMISSION_TIERS } from "./permissions.mjs";
import { createYoopModelRuntime, createYoopSession, pickInitialModel } from "./agent.mjs";
import { getSpinnerFrame, SubagentManager } from "./subagents.mjs";
import { openExternalEditorSync } from "./editor-launch.mjs";
import {
	buildYoopLogo,
	c,
	createEditorTheme,
	createMarkdownTheme,
	createSelectListTheme,
	footerBg,
	overlayBg,
	toolErrorBg,
	toolPendingBg,
	toolSuccessBg,
	userMessageBg,
} from "./theme.mjs";

const SLASH_COMMAND_NAMES = ["model", "thinking", "mode", "prompt", "agents", "project", "setting", "new", "help", "quit"];

const THINKING_LEVELS = ["off", "minimal", "low", "medium", "high", "xhigh"];

function setTerminalTitle(title) {
	if (process.stdout.isTTY) {
		process.stdout.write(`\x1b]0;${title}\x07`);
	}
}

function makeDivider(ch = "─", colorFn = c.border) {
	return {
		invalidate() {},
		render(width) {
			return [colorFn(ch.repeat(Math.max(10, width)))];
		},
	};
}

function shortPath(p) {
	if (!p) return "";
	const home = process.env.USERPROFILE || process.env.HOME || "";
	if (home && p.toLowerCase().startsWith(home.toLowerCase())) {
		return `~${p.slice(home.length)}`;
	}
	return p;
}

function makeOverlayCard(tuiLib, title, subtitle, inner, footerHint) {
	const box = new tuiLib.Box(2, 1, overlayBg);
	const titleLine = `${c.brandBold(`◆ ${title}`)}${subtitle ? `  ${c.muted(subtitle)}` : ""}`;
	box.addChild(new tuiLib.Text(titleLine, 0, 0));
	box.addChild(makeDivider("─", c.border));
	box.addChild(new tuiLib.Spacer(1));
	box.addChild(inner);
	if (footerHint) {
		box.addChild(new tuiLib.Spacer(1));
		box.addChild(new tuiLib.Text(c.subtle(footerHint), 0, 0));
	}
	return box;
}

export class YoopApp {
	constructor(options = {}) {
		this.initialProjectArg = options.project || null;
		this.tuiLib = null;
		this.terminal = null;
		this.tui = null;
		this.modelRuntime = null;
		this.availableModels = [];
		this.piSettingsPath = null;
		this.globalSettings = loadGlobalSettings();
		this.project = null;
		this.agentHandle = null;
		this.isRunning = false;
		this.isBusy = false;
		this.pendingStreamText = "";
		this.streamingComponent = null;
		this.toolCards = new Map();
		this.toolsExpanded = false;
		this.statusText = "";
		this.activeOverlayCount = 0;
		this.confirmQueue = Promise.resolve();
		this.documentBox = null;
		this.headerBox = null;
		this.transcript = null;
		this.transcriptScroll = null;
		this.subagentPanel = null;
		this.statusBar = null;
		this.editor = null;
		this.subagentTick = 0;
		this.subagentManager = new SubagentManager({
			onChange: (records) => this.renderSubagentPanel(records),
		});
	}

	get lang() {
		return this.globalSettings.uiLanguage || "zh-CN";
	}

	t(key) {
		return t(this.lang, key);
	}

	getSlashCommands() {
		return SLASH_COMMAND_NAMES.map((name) => ({
			name,
			description: this.t(`cmd_${name}`),
		}));
	}

	permLabel(tierId) {
		const key = `perm_${tierId}`;
		const translated = this.t(key);
		return translated === key ? getPermissionMeta(tierId).label : translated;
	}

	refreshAutocomplete() {
		this.editor?.setAutocompleteProvider(
			new this.tuiLib.CombinedAutocompleteProvider(this.getSlashCommands(), process.cwd()),
		);
	}

	async init() {
		ensureDefaultPromptFiles();
		this.tuiLib = await loadTui();
		this.terminal = new this.tuiLib.ProcessTerminal();
		this.tui = new this.tuiLib.TuiAltScreen(this.terminal, true, undefined, {
			mouse: true,
			wheelScrollLines: "auto",
			copyOnSelect: true,
			scrollToEndIndicator: () => overlayBg(c.brandBold(" ↓ 底部 ")),
		});

		// Upper scrollable transcript
		this.headerBox = new this.tuiLib.Container();
		this.transcript = new this.tuiLib.Container();
		this.documentBox = new this.tuiLib.Container();
		this.documentBox.addChild(this.headerBox);
		this.documentBox.addChild(this.transcript);

		this.transcriptScroll = new this.tuiLib.ScrollView(this.documentBox, {
			follow: "end",
			primary: true,
			overscroll: "contain",
			scrollbar: "auto",
			scrollbarTrackStyle: (t) => c.subtle(t),
			scrollbarThumbStyle: (t) => c.muted(t),
		});

		// Bottom-docked fixed panel: subagent monitor + editor + full-width footer status bar
		this.subagentPanel = new this.tuiLib.Container();
		this.editor = new this.tuiLib.Editor(this.tui, createEditorTheme(), {
			paddingX: 1,
			autocompleteMaxVisible: 8,
		});
		this.refreshAutocomplete();
		this.editor.onSubmit = (text) => {
			void this.handleSubmit(text);
		};

		this.statusBar = this.createStatusBarComponent();

		const dock = new this.tuiLib.VStack([
			{ component: this.subagentPanel, shrink: 1, minSize: 0 },
			{ component: this.editor, shrink: 1, minSize: 3 },
			{ component: this.statusBar, shrink: 0, minSize: 1 },
		]);

		const root = new this.tuiLib.VStack([
			{ component: this.transcriptScroll, basis: 0, grow: 1, shrink: 1, minSize: 1 },
			{ component: dock, basis: "auto", grow: 0, shrink: 1, minSize: 4 },
		]);

		this.tui.setLayoutRoot(root);

		// Global Ctrl+C / Ctrl+D handling when no overlay is open
		this.tui.addInputListener((data) => {
			if (this.activeOverlayCount > 0) return undefined;
			if (this.tuiLib.matchesKey(data, this.tuiLib.Key.ctrl("c"))) {
				if ((this.isBusy && this.agentHandle) || this.subagentManager.hasRunning()) {
					this.subagentManager.abortAll();
					if (this.agentHandle) void this.agentHandle.session.abort();
					this.appendNotice(this.t("interrupted"), "warn");
					return { consume: true };
				}
				this.quit();
				return { consume: true };
			}
			if (this.tuiLib.matchesKey(data, this.tuiLib.Key.ctrl("d")) && this.editor.getText() === "") {
				this.quit();
				return { consume: true };
			}
			if (this.tuiLib.matchesKey(data, this.tuiLib.Key.ctrl("o"))) {
				this.toggleToolsExpanded();
				return { consume: true };
			}
			return undefined;
		});

		this.renderHeader();
		this.tui.setFocus(this.editor);
		this.tui.start();
		this.isRunning = true;
		setTerminalTitle("Yoop");

		// Load Pi SDK ModelRuntime silently in background
		try {
			const rt = await createYoopModelRuntime();
			this.modelRuntime = rt.modelRuntime;
			this.piSettingsPath = rt.piSettingsPath;
			this.availableModels = [...(await this.modelRuntime.getAvailable())];
		} catch (err) {
			this.appendNotice(`模型运行时加载失败：${err?.message || err}`, "err");
		}

		// Always require explicit project selection unless --project was passed
		const bound = await this.ensureProjectBound();
		if (!bound) {
			this.quit();
			return;
		}

		await this.startSessionForProject(this.project);
	}

	createStatusBarComponent() {
		const self = this;
		const { visibleWidth, truncateToWidth } = this.tuiLib;
		return {
			invalidate() {},
			render(width) {
				const w = Math.max(20, width);
				const projName = self.project
					? self.project.config?.name || path.basename(self.project.root)
					: self.t("unbound");
				const permMeta = getPermissionMeta(self.getEffectivePermissionState().tier);
				const permColor =
					permMeta.id === "readonly" ? c.accent : permMeta.id === "ask" ? c.warn : c.ok;
				const ps = self.getEffectivePromptState();
				const mainList = listMainPrompts();
				const mainLabel = mainList.find((m) => m.id === ps.mainPromptId)?.label || ps.mainPromptId;

				const model = self.agentHandle?.session?.model;
				const modelLabel = model ? model.id : self.t("noModel");
				const thinkLabel = self.agentHandle?.session?.thinkingLevel || "";
				const rightParts = [];
				if (self.statusText) {
					rightParts.push(c.warn(self.statusText));
				} else if (self.isBusy) {
					rightParts.push(c.brandBold(self.t("busy")));
				}
				rightParts.push(c.accent(`${modelLabel}${thinkLabel ? `·${thinkLabel}` : ""}`));
				const rightStr = self.project ? rightParts.join(c.subtle("  ")) : c.subtle(self.t("escQuit"));

				const leftParts = self.project
					? [
							`${c.brand("◈")} ${c.bold(projName)}`,
							permColor(`[${self.permLabel(permMeta.id)}]`),
							c.muted(`${mainLabel}${ps.moduleIds.length > 0 ? ` · +${ps.moduleIds.length}` : ""}`),
						]
					: [`${c.brand("◈")} ${c.muted(self.t("unbound"))}`];
				let leftStr = leftParts.join(c.subtle("  "));

				const rightW = visibleWidth(rightStr);
				const maxLeftW = Math.max(8, w - rightW - 4);
				if (visibleWidth(leftStr) > maxLeftW) {
					leftStr = truncateToWidth(leftStr, maxLeftW, "…");
				}
				const gap = Math.max(2, w - 2 - visibleWidth(leftStr) - rightW);
				const content = ` ${leftStr}${" ".repeat(gap)}${rightStr} `;
				return [footerBg(content)];
			},
		};
	}

	renderHeader() {
		this.headerBox.clear();
		const logoText = buildYoopLogo(this.t("tagline")).map((l) => c.brand(l)).join("\n");
		this.headerBox.addChild(new this.tuiLib.Spacer(1));
		this.headerBox.addChild(new this.tuiLib.Text(logoText, 1, 0));
		this.headerBox.addChild(new this.tuiLib.Text(c.subtle(`  ${this.t("headerHint")}`), 1, 0));
		this.headerBox.addChild(new this.tuiLib.Spacer(1));
		this.headerBox.addChild(makeDivider("─", c.border));
		this.tui.requestRender();
	}

	getEffectivePromptState() {
		const mainPromptId =
			this.project?.config?.mainPrompt || this.globalSettings.defaultMainPrompt || "anti-fish-bagu";
		const moduleIds = Array.isArray(this.project?.config?.modules)
			? this.project.config.modules
			: Array.isArray(this.globalSettings.defaultModules)
				? this.globalSettings.defaultModules
				: [];
		const moduleOptions =
			this.project?.config?.moduleOptions && typeof this.project.config.moduleOptions === "object"
				? this.project.config.moduleOptions
				: {};
		const defaultCotLanguage = this.globalSettings.defaultCotLanguage || "zh-CN";
		const themeText =
			this.project?.themeFile && fs.existsSync(this.project.themeFile)
				? fs.readFileSync(this.project.themeFile, "utf8")
				: "";
		return { mainPromptId, moduleIds, moduleOptions, defaultCotLanguage, themeText };
	}

	getEffectivePermissionState() {
		const tier = this.project?.config?.permission || this.globalSettings.defaultPermission || "ask";
		const autoAllowBash = Boolean(this.globalSettings.autoAllowBash);
		return { tier, autoAllowBash };
	}

	updateStatusBar() {
		this.tui?.requestRender();
	}

	appendLine(text) {
		this.transcript.addChild(new this.tuiLib.Text(text, 1, 0));
		this.tui.requestRender();
	}

	appendNotice(msg, level = "info") {
		const color = level === "err" ? c.err : level === "warn" ? c.warn : level === "ok" ? c.ok : c.muted;
		this.transcript.addChild(new this.tuiLib.Text(color(`› ${msg}`), 1, 0));
		this.tui.requestRender();
	}

	appendUserMessage(text) {
		this.transcript.addChild(new this.tuiLib.Spacer(1));
		this.transcript.addChild(
			new this.tuiLib.Markdown(text, 1, 1, createMarkdownTheme(), {
				color: (s) => c.userText(s),
				bgColor: userMessageBg,
			}),
		);
		this.tui.requestRender();
	}

	formatToolDisplayPath(rawPath) {
		if (!rawPath) return "";
		const s = String(rawPath);
		if (this.project?.root) {
			const abs = path.isAbsolute(s) ? path.resolve(s) : path.resolve(this.project.root, s);
			const rel = path.relative(path.resolve(this.project.root), abs);
			if (rel === "") return ".";
			if (!rel.startsWith("..") && !path.isAbsolute(rel)) {
				return rel.replace(/\\/g, "/");
			}
		}
		return shortPath(s);
	}

	formatToolHeader(toolName, args) {
		const name = String(toolName || "");
		const lower = name.toLowerCase();
		if (lower === "read" || lower === "write" || lower === "edit") {
			const p = this.formatToolDisplayPath(args?.path);
			let suffix = "";
			if (lower === "read" && (args?.offset || args?.limit)) {
				const start = args?.offset || 1;
				const end = args?.limit ? start + args.limit - 1 : "";
				suffix = c.subtle(`:${start}${end ? `-${end}` : ""}`);
			}
			return `${c.toolTitle(name)} ${c.toolArg(p)}${suffix}`;
		}
		if (lower === "ls") {
			const p = this.formatToolDisplayPath(args?.path || ".");
			return `${c.toolTitle("ls")} ${c.toolArg(p)}`;
		}
		if (lower === "find") {
			const pat = args?.pattern ? String(args.pattern) : "*";
			const p = args?.path ? ` in ${this.formatToolDisplayPath(args.path)}` : "";
			return `${c.toolTitle("find")} ${c.toolArg(pat)}${c.subtle(p)}`;
		}
		if (lower === "grep") {
			const pat = args?.pattern ? `/${String(args.pattern)}/` : "";
			const p = args?.path ? ` in ${this.formatToolDisplayPath(args.path)}` : "";
			return `${c.toolTitle("grep")} ${c.toolArg(pat)}${c.subtle(p)}`;
		}
		if (lower === "bash" || lower === "powershell") {
			const cmd = String(args?.command || "").replace(/\s+/g, " ").slice(0, 72);
			return `${c.toolTitle("$")} ${c.toolArg(cmd)}`;
		}
		if (lower === "subagent") {
			const role = String(args?.role || "");
			return `${c.toolTitle("subagent")} ${c.accent(role)}`;
		}
		return c.toolTitle(name);
	}

	extractToolOutputText(result) {
		if (!result) return "";
		if (typeof result === "string") return result;
		if (Array.isArray(result.content)) {
			return result.content
				.filter((part) => part && part.type === "text" && typeof part.text === "string")
				.map((part) => part.text)
				.join("\n")
				.trim();
		}
		return "";
	}

	buildToolCardBody(card) {
		const header = this.formatToolHeader(card.toolName, card.args);
		if (card.status === "pending") {
			return new this.tuiLib.Text(header, 0, 0);
		}

		const rawOutput = this.extractToolOutputText(card.result);
		const lines = rawOutput ? rawOutput.split(/\r?\n/) : [];
		const lower = String(card.toolName || "").toLowerCase();
		const expanded = card.expanded ?? this.toolsExpanded;

		let previewLines = [];
		let remaining = 0;

		if (card.isError) {
			const maxErr = expanded ? lines.length : 4;
			previewLines = lines.slice(0, maxErr).map((l) => c.toolError(l));
			remaining = Math.max(0, lines.length - maxErr);
		} else if (expanded) {
			previewLines = lines.map((l) => c.toolOutput(l));
		} else if (lower === "ls" || lower === "find" || lower === "grep") {
			const maxPreview = 6;
			previewLines = lines.slice(0, maxPreview).map((l) => c.toolOutput(l));
			remaining = Math.max(0, lines.length - maxPreview);
		} else if (lower === "read") {
			const fpLine = lines.findLast?.((l) => l.startsWith("[文件指纹:"));
			if (fpLine) {
				previewLines = [c.subtle(fpLine)];
			} else if (lines.length > 0) {
				previewLines = [c.subtle(`${lines.length} 行`)];
			}
		} else if (lower === "write" || lower === "edit") {
			const fpLine = lines.findLast?.((l) => l.startsWith("[文件指纹"));
			if (fpLine) previewLines = [c.subtle(fpLine)];
		} else if (lines.length > 0) {
			const maxPreview = 4;
			previewLines = lines.slice(0, maxPreview).map((l) => c.toolOutput(l));
			remaining = Math.max(0, lines.length - maxPreview);
		}

		const out = [header, ...previewLines];
		if (remaining > 0) {
			out.push(c.subtle(`… (${remaining} more lines, Ctrl+O or click)`));
		}
		return new this.tuiLib.Text(out.join("\n"), 0, 0);
	}

	updateToolCard(card) {
		const bg =
			card.status === "pending"
				? toolPendingBg
				: card.isError
					? toolErrorBg
					: toolSuccessBg;
		card.box.setBgFn(bg);
		card.box.clear();
		card.box.addChild(this.buildToolCardBody(card));
		card.box.invalidate();
		this.tui.requestRender();
	}

	toggleToolsExpanded() {
		this.toolsExpanded = !this.toolsExpanded;
		for (const card of this.toolCards.values()) {
			card.expanded = undefined;
			this.updateToolCard(card);
		}
	}

	renderSubagentPanel(records) {
		if (!this.subagentPanel || !this.tuiLib) return;
		this.subagentPanel.clear();
		if (!records || records.length === 0) {
			this.tui.requestRender();
			return;
		}
		this.subagentTick++;
		const spinner = getSpinnerFrame(this.subagentTick);
		const runningCount = records.filter((r) => r.status === "running").length;
		const title =
			runningCount > 0
				? `${c.brandBold("◈ 子代理")} ${c.muted(`${runningCount}/${records.length}`)}  ${c.subtle("/agents")}`
				: `${c.muted("◈ 子代理")} ${c.subtle(`${records.length} 已完成  /agents`)}`;

		this.subagentPanel.addChild(makeDivider("┄", c.subtle));
		this.subagentPanel.addChild(new this.tuiLib.Text(title, 1, 0));

		const visible = records.slice(-4);
		for (const r of visible) {
			const elapsed = (((r.endedAt || Date.now()) - r.startedAt) / 1000).toFixed(1);
			const icon =
				r.status === "running"
					? c.brandBold(spinner)
					: r.status === "done"
						? c.ok("✓")
						: r.status === "aborted"
							? c.warn("⊘")
							: c.err("✕");
			const modeTag = r.readOnly ? c.subtle("[只读]") : c.warn("[可写]");
			const toolTag = r.currentTool ? ` ${c.accent(r.currentTool)}` : "";
			const meta = c.muted(`${elapsed}s · ${r.chars}字`);
			this.subagentPanel.addChild(
				new this.tuiLib.Text(`  ${icon} ${c.bold(r.role)} ${modeTag}${toolTag}  ${meta}`, 1, 0),
			);
			const subLine =
				r.status === "error"
					? c.err(`    ${r.error}`)
					: r.preview
						? c.subtle(`    ${r.preview}`)
						: "";
			if (subLine) {
				this.subagentPanel.addChild(new this.tuiLib.Text(subLine, 1, 0));
			}
		}
		this.tui.requestRender();
	}

	// ── Floating Overlay Modals (never disturb fixed bottom dock) ──

	openOverlay(component, options = {}) {
		this.activeOverlayCount++;
		const handle = this.tui.showOverlay(component, {
			anchor: "center",
			width: options.width || "74%",
			minWidth: options.minWidth || 46,
			maxHeight: options.maxHeight || "80%",
			margin: 1,
		});
		return {
			close: () => {
				handle.hide();
				this.activeOverlayCount = Math.max(0, this.activeOverlayCount - 1);
				if (this.activeOverlayCount === 0 && this.isRunning) {
					this.tui.setFocus(this.editor);
				}
				this.tui.requestRender();
			},
		};
	}

	async selectMenu(title, items, opts = {}) {
		if (!items || items.length === 0) return null;
		const maxVisible = Math.min(opts.maxVisible || 10, Math.max(4, items.length));
		const selectList = new this.tuiLib.SelectList(items, maxVisible, createSelectListTheme());
		if (typeof opts.initialIndex === "number" && opts.initialIndex >= 0) {
			selectList.setSelectedIndex(Math.min(opts.initialIndex, items.length - 1));
		}
		const body = new this.tuiLib.Container();
		if (opts.headerNode) {
			body.addChild(opts.headerNode);
			body.addChild(new this.tuiLib.Spacer(1));
		}
		let searchInput = null;
		if (opts.searchable) {
			searchInput = new this.tuiLib.Input();
			body.addChild(new this.tuiLib.Text(c.muted(this.t("filter")), 0, 0));
			body.addChild(searchInput);
			body.addChild(new this.tuiLib.Spacer(1));
		}
		body.addChild(selectList);
		const panel = makeOverlayCard(
			this.tuiLib,
			title,
			opts.subtitle || "",
			body,
			opts.footerHint || this.t("hintSelect"),
		);

		return await new Promise((resolve) => {
			const overlay = this.openOverlay(panel, {
				width: opts.width || "72%",
				minWidth: 46,
				maxHeight: opts.maxHeight || "82%",
			});
			this.tui.setFocus(opts.searchable ? searchInput : selectList);
			this.tui.requestRender();

			let done = false;
			let removeListener = null;
			const finish = (val) => {
				if (done) return;
				done = true;
				if (removeListener) removeListener();
				overlay.close();
				resolve(val);
			};

			selectList.onSelect = (item) => finish(item.value);
			selectList.onCancel = () => finish(null);

			if (opts.searchable && searchInput) {
				searchInput.onSubmit = () => selectList.handleInput("\r");
				searchInput.onEscape = () => finish(null);
				removeListener = this.tui.addInputListener((data) => {
					if (
						this.tuiLib.matchesKey(data, this.tuiLib.Key.up) ||
						this.tuiLib.matchesKey(data, this.tuiLib.Key.down)
					) {
						selectList.handleInput(data);
						this.tui.requestRender();
						return { consume: true };
					}
					if (this.tuiLib.matchesKey(data, this.tuiLib.Key.ctrl("c"))) {
						finish(null);
						return { consume: true };
					}
					setTimeout(() => {
						if (!done) {
							selectList.setFilter(searchInput.getValue());
							this.tui.requestRender();
						}
					}, 0);
					return undefined;
				});
			} else {
				removeListener = this.tui.addInputListener((data) => {
					if (this.tuiLib.matchesKey(data, this.tuiLib.Key.ctrl("c"))) {
						finish(null);
						return { consume: true };
					}
					if (opts.onKey) {
						const res = opts.onKey(data, selectList);
						if (res?.consume) {
							this.tui.requestRender();
							return { consume: true };
						}
						if (res?.finish !== undefined) {
							finish(res.finish);
							return { consume: true };
						}
					}
					return undefined;
				});
			}
		});
	}

	async promptTextInput(title, { subtitle = "", initialValue = "", hint = "Enter · Esc" } = {}) {
		const input = new this.tuiLib.Input();
		if (initialValue) input.setValue(initialValue);
		const panel = makeOverlayCard(this.tuiLib, title, subtitle, input, hint);

		return await new Promise((resolve) => {
			const overlay = this.openOverlay(panel, { width: "68%", minWidth: 44, maxHeight: "40%" });
			this.tui.setFocus(input);
			this.tui.requestRender();

			let done = false;
			const removeListener = this.tui.addInputListener((data) => {
				if (this.tuiLib.matchesKey(data, this.tuiLib.Key.ctrl("c"))) {
					finish(null);
					return { consume: true };
				}
				return undefined;
			});
			const finish = (val) => {
				if (done) return;
				done = true;
				removeListener();
				overlay.close();
				resolve(val);
			};
			input.onSubmit = (val) => finish(val.trim());
			input.onEscape = () => finish(null);
		});
	}

	confirmDialog(title, detailText) {
		// Serialize confirmations so parallel writable subagents don't collide over overlays
		const task = this.confirmQueue.then(async () => {
			const res = await this.selectMenu(
				title,
				[
					{ value: "yes", label: this.t("allow") },
					{ value: "no", label: this.t("deny") },
				],
				{
					subtitle: detailText,
					footerHint: this.t("hintConfirm"),
					width: "58%",
				},
			);
			return res === "yes";
		});
		this.confirmQueue = task.catch(() => {});
		return task;
	}

	async showPreview(title, content) {
		const md = new this.tuiLib.Markdown(content || "（空）", 0, 0, createMarkdownTheme());
		let scrollOffset = 0;
		const termH = () => Math.max(12, this.terminal?.rows || 24);
		const viewRows = () => Math.max(6, Math.floor(termH() * 0.72) - 5);

		const scrollable = {
			invalidate() {
				md.invalidate?.();
			},
			render(width) {
				const all = md.render(Math.max(20, width));
				const maxRows = viewRows();
				const maxOff = Math.max(0, all.length - maxRows);
				if (scrollOffset > maxOff) scrollOffset = maxOff;
				if (scrollOffset < 0) scrollOffset = 0;
				const slice = all.slice(scrollOffset, scrollOffset + maxRows);
				if (all.length > maxRows) {
					slice.push(c.subtle(`── ${scrollOffset + 1}-${scrollOffset + maxRows} / ${all.length} ──`));
				}
				return slice;
			},
		};

		const panel = makeOverlayCard(
			this.tuiLib,
			title,
			"",
			scrollable,
			this.t("hintPreview"),
		);

		await new Promise((resolve) => {
			const overlay = this.openOverlay(panel, {
				width: "84%",
				minWidth: 50,
				maxHeight: "86%",
			});
			this.tui.setFocus(null);
			this.tui.requestRender();

			let done = false;
			const close = () => {
				if (done) return;
				done = true;
				removeListener();
				overlay.close();
				resolve();
			};
			const removeListener = this.tui.addInputListener((data) => {
				if (
					this.tuiLib.matchesKey(data, this.tuiLib.Key.enter) ||
					this.tuiLib.matchesKey(data, this.tuiLib.Key.escape) ||
					this.tuiLib.matchesKey(data, this.tuiLib.Key.ctrl("c"))
				) {
					close();
					return { consume: true };
				}
				if (this.tuiLib.matchesKey(data, this.tuiLib.Key.down) || data === "j") {
					scrollOffset += 1;
					this.tui.requestRender();
					return { consume: true };
				}
				if (this.tuiLib.matchesKey(data, this.tuiLib.Key.up) || data === "k") {
					scrollOffset = Math.max(0, scrollOffset - 1);
					this.tui.requestRender();
					return { consume: true };
				}
				if (this.tuiLib.matchesKey(data, this.tuiLib.Key.pageDown)) {
					scrollOffset += Math.max(4, viewRows() - 2);
					this.tui.requestRender();
					return { consume: true };
				}
				if (this.tuiLib.matchesKey(data, this.tuiLib.Key.pageUp)) {
					scrollOffset = Math.max(0, scrollOffset - Math.max(4, viewRows() - 2));
					this.tui.requestRender();
					return { consume: true };
				}
				return { consume: true };
			});
		});
	}

	async editPromptFileInteractive(title, filePath, currentText, saveFn) {
		const mode = await this.selectMenu(
			title,
			[
				{ value: "external", label: this.t("externalEditor"), description: this.globalSettings.externalEditor },
				{ value: "inline", label: this.t("inlineEditor"), description: this.t("inlineEditorDesc") },
				{ value: "view", label: this.t("preview") },
			],
			{ subtitle: shortPath(filePath) },
		);

		if (!mode) return false;
		if (mode === "view") {
			await this.showPreview(title, currentText);
			return false;
		}
		if (mode === "external") {
			if (!fs.existsSync(filePath)) saveFn(currentText || "");
			const res = openExternalEditorSync(filePath, this.globalSettings.externalEditor, this.terminal);
			this.tui.start();
			this.tui.requestRender(true);
			if (!res.ok) {
				this.appendNotice(`${this.t("error")}: ${res.error}`, "err");
				return false;
			}
			const updated = fs.existsSync(filePath) ? fs.readFileSync(filePath, "utf8") : "";
			if (saveFn(updated) === false) return false;
			this.appendNotice(`${this.t("saved")}: ${title}`, "ok");
			return true;
		}

		const ed = new this.tuiLib.Editor(this.tui, createEditorTheme(), { paddingX: 1 });
		ed.setText(currentText || "");
		const panel = makeOverlayCard(
			this.tuiLib,
			title,
			shortPath(filePath),
			ed,
			this.t("hintEditor"),
		);
		const savedText = await new Promise((resolve) => {
			const overlay = this.openOverlay(panel, { width: "84%", minWidth: 50, maxHeight: "82%" });
			this.tui.setFocus(ed);
			this.tui.requestRender();

			let done = false;
			const finish = (val) => {
				if (done) return;
				done = true;
				removeListener();
				overlay.close();
				resolve(val);
			};
			ed.onSubmit = (text) => finish(text);
			const removeListener = this.tui.addInputListener((data) => {
				if (this.tuiLib.matchesKey(data, this.tuiLib.Key.ctrl("s"))) {
					finish(ed.getText());
					return { consume: true };
				}
				if (
					this.tuiLib.matchesKey(data, this.tuiLib.Key.escape) ||
					this.tuiLib.matchesKey(data, this.tuiLib.Key.ctrl("c"))
				) {
					finish(null);
					return { consume: true };
				}
				return undefined;
			});
		});

		if (savedText === null) return false;
		if (saveFn(savedText) === false) return false;
		this.appendNotice(`${this.t("saved")}: ${title}`, "ok");
		return true;
	}

	// ── Explicit Project Selection (never auto-bind cwd) ──

	async ensureProjectBound() {
		if (this.initialProjectArg) {
			const target = path.resolve(this.initialProjectArg);
			if (!isYoopProject(target)) {
				initYoopProject(target, { permission: this.globalSettings.defaultPermission || "ask" });
			}
			this.project = loadProject(target);
			return true;
		}
		return await this.pickOrCreateProject({ mandatory: true });
	}

	async pickOrCreateProject({ mandatory = false } = {}) {
		while (true) {
			const cwd = path.resolve(process.cwd());
			const cwdIsProject = isYoopProject(cwd);
			const recent = loadRecentProjects().filter(
				(p) => !cwdIsProject || path.resolve(p).toLowerCase() !== cwd.toLowerCase(),
			);

			const items = [];
			if (cwdIsProject) {
				items.push({ value: cwd, label: `◉ ${path.basename(cwd)}`, description: `${this.t("currentTag")} · ${shortPath(cwd)}` });
			}
			for (const p of recent) {
				items.push({ value: p, label: path.basename(p), description: shortPath(p) });
			}
			items.push(
				{ value: "__create_desktop__", label: this.t("newDesktop"), description: shortPath(resolveUserSpecialDir("desktop")) },
				{ value: "__create_docs__", label: this.t("newDocs"), description: shortPath(resolveUserSpecialDir("documents")) },
				{ value: "__create_custom__", label: this.t("newCustom") },
				{ value: "__open_custom__", label: this.t("openDir") },
			);
			if (!cwdIsProject) {
				items.push({ value: "__init_cwd__", label: this.t("initCwd"), description: shortPath(cwd) });
			}

			const choice = await this.selectMenu(mandatory ? this.t("selectProject") : this.t("switchProject"), items, {
				footerHint: mandatory ? this.t("hintSelectQuit") : this.t("hintSelect"),
				maxVisible: 12,
				width: "84%",
			});

			if (!choice) return false;

			if (choice === "__create_desktop__" || choice === "__create_docs__") {
				const base = resolveUserSpecialDir(choice === "__create_desktop__" ? "desktop" : "documents");
				const name = await this.promptTextInput("项目名称", { subtitle: base });
				if (!name) continue;
				const root = path.join(base, name);
				initYoopProject(root, { name, permission: this.globalSettings.defaultPermission || "ask" });
				this.project = loadProject(root);
				return true;
			}

			if (choice === "__create_custom__") {
				const parentDir = await this.promptTextInput("父目录", { initialValue: cwd });
				if (!parentDir) continue;
				const name = await this.promptTextInput("项目名称", { subtitle: parentDir });
				if (!name) continue;
				const root = path.join(path.resolve(parentDir), name);
				initYoopProject(root, { name, permission: this.globalSettings.defaultPermission || "ask" });
				this.project = loadProject(root);
				return true;
			}

			if (choice === "__init_cwd__") {
				initYoopProject(cwd, { permission: this.globalSettings.defaultPermission || "ask" });
				this.project = loadProject(cwd);
				return true;
			}

			if (choice === "__open_custom__") {
				const dir = await this.promptTextInput("项目路径", { initialValue: cwd });
				if (!dir) continue;
				const abs = path.resolve(dir);
				if (!isYoopProject(abs)) {
					initYoopProject(abs, { permission: this.globalSettings.defaultPermission || "ask" });
				}
				this.project = loadProject(abs);
				return true;
			}

			this.project = loadProject(choice);
			return true;
		}
	}

	// ── Session lifecycle (Pi SDK as pure Agent provider) ──

	async startSessionForProject(project) {
		if (this.agentHandle) {
			this.agentHandle.session.dispose();
			this.agentHandle = null;
		}
		this.transcript.clear();
		this.toolCards.clear();
		this.streamingComponent = null;
		this.pendingStreamText = "";
		this.renderHeader();

		const model = pickInitialModel(this.availableModels, this.globalSettings, this.piSettingsPath);
		if (!model) {
			this.appendNotice(this.t("noModelsFound"), "err");
		}

		if (this.modelRuntime) {
			this.agentHandle = await createYoopSession({
				project,
				getPromptState: () => this.getEffectivePromptState(),
				getPermissionState: () => this.getEffectivePermissionState(),
				onConfirmWrite: async ({ summary }) => {
					return await this.confirmDialog(this.t("allowEdit"), summary);
				},
				subagentManager: this.subagentManager,
				onFingerprintEvent: ({ type, path: filePath }) => {
					const label = type === "STALE" ? this.t("staleWarn") : this.t("unreadWarn");
					this.appendNotice(`[${label}] ${path.basename(filePath)} — ${this.t("rereadHint")}`, "warn");
				},
				onBanWordsWarning: ({ path: filePath, hits }) => {
					this.appendNotice(`[${this.t("banWordWarnNotice")}] ${path.basename(filePath)}: ${hits.join("、")}`, "warn");
				},
				modelRuntime: this.modelRuntime,
				model,
				thinkingLevel: this.globalSettings.defaultThinkingLevel || "medium",
			});

			this.agentHandle.session.subscribe((event) => this.handleSessionEvent(event));
		}

		setTerminalTitle(`Yoop · ${project.config?.name || path.basename(project.root)}`);
		this.appendNotice(`${project.config?.name || path.basename(project.root)}  ${c.subtle(project.root)}`, "ok");
		const sizeHint = getModelSizeHint(this.agentHandle?.session?.model);
		if (sizeHint) {
			this.appendNotice(sizeHint, "warn");
		}
		this.updateStatusBar();
	}

	handleSessionEvent(event) {
		if (event.type === "message_start") {
			if (event.message?.role === "assistant") {
				this.pendingStreamText = "";
				this.streamingComponent = null;
			}
		} else if (event.type === "message_update") {
			const ae = event.assistantMessageEvent;
			if (ae?.type === "text_delta") {
				const delta = ae.delta || "";
				if (!this.streamingComponent) {
					if (!delta.trim()) return;
					this.transcript.addChild(new this.tuiLib.Spacer(1));
					this.streamingComponent = new this.tuiLib.Markdown("", 1, 0, createMarkdownTheme());
					this.transcript.addChild(this.streamingComponent);
				}
				this.pendingStreamText += delta;
				this.streamingComponent.setText(this.pendingStreamText);
				this.tui.requestRender();
			} else if (ae?.type === "thinking_start") {
				this.statusText = this.t("thinking");
				this.updateStatusBar();
			} else if (ae?.type === "thinking_end") {
				this.statusText = "";
				this.updateStatusBar();
			}
		} else if (event.type === "message_end") {
			this.streamingComponent = null;
			this.pendingStreamText = "";
			this.statusText = "";
			this.updateStatusBar();
		} else if (event.type === "tool_execution_start") {
			const id = event.toolCallId || `tool-${Date.now()}-${Math.random()}`;
			const box = new this.tuiLib.Box(1, 0, toolPendingBg);
			const card = {
				id,
				toolName: event.toolName,
				args: event.args,
				status: "pending",
				isError: false,
				result: null,
				expanded: undefined,
				box,
			};
			this.toolCards.set(id, card);
			this.updateToolCard(card);
			this.transcript.addChild(new this.tuiLib.Spacer(1));
			const region = new this.tuiLib.MouseRegion(box, (ev) => {
				if (card.status === "pending" || ev.type !== "click" || ev.button !== "left") return undefined;
				card.expanded = !(card.expanded ?? this.toolsExpanded);
				this.updateToolCard(card);
				return { handled: true };
			});
			this.transcript.addChild(region);
			this.tui.requestRender();
		} else if (event.type === "tool_execution_end") {
			const card = this.toolCards.get(event.toolCallId);
			if (card) {
				card.status = "done";
				card.isError = Boolean(event.isError);
				card.result = event.result;
				this.updateToolCard(card);
			}
		}
	}

	async handleSubmit(rawText) {
		const text = (rawText || "").trim();
		if (!text) return;

		if (text.startsWith("/")) {
			await this.handleCommand(text);
			return;
		}

		if (this.isBusy) {
			this.appendNotice(this.t("generating"), "warn");
			return;
		}
		if (!this.agentHandle) {
			this.appendNotice(this.t("modelNotReady"), "err");
			return;
		}

		this.editor.addToHistory(text);
		this.appendUserMessage(text);
		this.isBusy = true;
		this.updateStatusBar();
		try {
			await this.agentHandle.session.prompt(text);
		} catch (err) {
			this.appendNotice(`出错：${err?.message || err}`, "err");
		} finally {
			this.isBusy = false;
			this.statusText = "";
			this.streamingComponent = null;
			this.updateStatusBar();
		}
	}

	async handleCommand(input) {
		const [cmdRaw] = input.slice(1).split(/\s+/);
		const cmd = (cmdRaw || "").toLowerCase();

		if (cmd === "quit" || cmd === "exit") {
			this.quit();
			return;
		}
		if (cmd === "help") return await this.cmdHelp();
		if (cmd === "model") return await this.cmdModel();
		if (cmd === "thinking") return await this.cmdThinking();
		if (cmd === "mode") return await this.cmdMode();
		if (cmd === "prompt") return await this.cmdPrompt();
		if (cmd === "agents" || cmd === "agent") return await this.cmdAgents();
		if (cmd === "project") {
			const changed = await this.pickOrCreateProject({ mandatory: false });
			if (changed) await this.startSessionForProject(this.project);
			return;
		}
		if (cmd === "setting" || cmd === "settings") return await this.cmdSetting();
		if (cmd === "new") return await this.startSessionForProject(this.project);

		this.appendNotice(`未知命令：/${cmd}`, "warn");
	}

	async cmdHelp() {
		const help = [
			`- \`/model\`　${this.t("cmd_model")}`,
			`- \`/thinking\`　${this.t("cmd_thinking")}`,
			`- \`/mode\`　${this.t("cmd_mode")}`,
			`- \`/prompt\`　${this.t("cmd_prompt")}`,
			`- \`/agents\`　${this.t("cmd_agents")}`,
			`- \`/project\`　${this.t("cmd_project")}`,
			`- \`/setting\`　${this.t("cmd_setting")}`,
			`- \`/new\`　${this.t("cmd_new")}`,
			`- \`/quit\`　${this.t("cmd_quit")}`,
			"",
			this.t("helpKeys"),
		].join("\n");
		await this.showPreview(this.t("help"), help);
	}

	async cmdModel() {
		if (!this.modelRuntime || !this.agentHandle) {
			this.appendNotice(this.t("modelNotReady"), "err");
			return;
		}
		this.availableModels = [...(await this.modelRuntime.getAvailable())];
		const items = this.availableModels.map((m) => ({
			value: `${m.provider}\0${m.id}`,
			label: m.id,
			description: m.provider,
		}));
		const cur = this.agentHandle.session.model;
		const picked = await this.selectMenu(this.t("model"), items, {
			subtitle: cur ? `${cur.provider}/${cur.id}` : "",
			searchable: true,
			maxVisible: 12,
		});
		if (!picked) return;
		const [provider, id] = picked.split("\0");
		const target = this.availableModels.find((m) => m.provider === provider && m.id === id);
		if (!target) return;

		await this.agentHandle.session.setModel(target);
		this.globalSettings.defaultProvider = provider;
		this.globalSettings.defaultModel = id;
		saveGlobalSettings(this.globalSettings);

		this.appendNotice(`${this.t("model")}：${provider}/${id}`, "ok");
		const hint = getModelSizeHint(target);
		if (hint) this.appendNotice(hint, "warn");
		this.updateStatusBar();
	}

	async cmdThinking() {
		if (!this.agentHandle) {
			this.appendNotice(this.t("modelNotReady"), "err");
			return;
		}
		const cur = this.agentHandle.session.thinkingLevel || "medium";
		const curIdx = Math.max(0, THINKING_LEVELS.indexOf(cur));
		const picked = await this.selectMenu(
			this.t("thinkingLevel"),
			THINKING_LEVELS.map((l) => ({ value: l, label: `${l === cur ? "● " : "  "}${l}` })),
			{
				subtitle: this.agentHandle.session.model?.id || "",
				initialIndex: curIdx,
				width: "48%",
			},
		);
		if (!picked) return;
		this.agentHandle.session.setThinkingLevel(picked);
		this.globalSettings.defaultThinkingLevel = picked;
		saveGlobalSettings(this.globalSettings);
		this.appendNotice(`${this.t("thinkingLevel")}：${picked}`, "ok");
		this.updateStatusBar();
	}

	async cmdMode() {
		const curTier = this.getEffectivePermissionState().tier;
		const items = PERMISSION_TIERS.map((tItem) => ({
			value: tItem.id,
			label: `${tItem.id === curTier ? "● " : "  "}${this.permLabel(tItem.id)}`,
			description: tItem.description,
		}));
		const picked = await this.selectMenu(this.t("permission"), items, {
			subtitle: this.project?.config?.name || "",
		});
		if (!picked) return;
		this.project.config.permission = picked;
		saveProjectConfig(this.project.root, this.project.config);
		if (this.agentHandle) this.agentHandle.syncTools();
		this.appendNotice(`${this.t("permission")}：${this.permLabel(picked)}`, "ok");
		this.updateStatusBar();
	}

	setBanWordsOption(patch) {
		if (!this.project.config.moduleOptions || typeof this.project.config.moduleOptions !== "object") {
			this.project.config.moduleOptions = {};
		}
		const cur = getBanWordsConfig(this.project.config.moduleOptions);
		this.project.config.moduleOptions["hard-ban-words"] = { ...cur, ...patch };
		saveProjectConfig(this.project.root, this.project.config);
	}

	toggleModuleId(modId) {
		const ps = this.getEffectivePromptState();
		const mods = listPromptModules();
		const meta = mods.find((m) => m.id === modId);
		const nextSet = new Set(ps.moduleIds);
		if (nextSet.has(modId)) {
			nextSet.delete(modId);
		} else {
			nextSet.add(modId);
			// Shortcut ban-word presets automatically feed into and activate unified hard-ban-words
			if (meta?.type === "ban-words-preset" && meta.target) {
				nextSet.add(meta.target);
			}
		}
		this.project.config.modules = [...nextSet];
		saveProjectConfig(this.project.root, this.project.config);
		this.updateStatusBar();
	}

	async openModuleDetail(modId) {
		while (true) {
			const ps = this.getEffectivePromptState();
			const enabled = ps.moduleIds.includes(modId);
			const detail = readModuleDetail(modId, {
				moduleIds: ps.moduleIds,
				moduleOptions: ps.moduleOptions,
				defaultCotLanguage: ps.defaultCotLanguage,
			});
			if (!detail) return;

			const isBanHub = detail.type === "ban-words";
			const isBanPreset = detail.type === "ban-words-preset";
			const banEff = isBanHub ? resolveEffectiveBanWords(ps.moduleIds, ps.moduleOptions) : null;

			const previewLines = [];
			if (detail.summary) {
				previewLines.push(c.muted(`${this.t("summary")}：`) + c.text(detail.summary));
			}
			if (isBanHub && banEff) {
				const sources = banEff.activePresets.map((p) => `${p.label}(${p.count})`);
				if (banEff.customWords.length > 0) sources.push(`自定义(${banEff.customWords.length})`);
				previewLines.push(
					c.muted(`${this.t("banWordsList")}：`) +
						`${banEff.words.length} 词 / ${banEff.patterns.length} 句式` +
						(sources.length > 0 ? `  ${c.subtle(sources.join(" · "))}` : ""),
				);
			} else if (isBanPreset) {
				previewLines.push(
					c.subtle(`${this.t("readonlyPresetTag")} · ${this.t("feedsIntoBanHub")} · ${detail.words.length} 词 / ${detail.patterns.length} 句式`),
				);
			} else {
				const bodyLines = (detail.resolvedContent || detail.content || "").split(/\r?\n/).filter(Boolean);
				if (bodyLines.length > 0) {
					const snippet = bodyLines.slice(0, 4).join("\n");
					const more = bodyLines.length > 4 ? `\n${c.subtle(`… (+${bodyLines.length - 4})`)}` : "";
					previewLines.push(c.muted(`${this.t("appliedContent")}：`) + "\n" + c.subtle(snippet) + more);
				}
			}
			const headerNode = new this.tuiLib.Text(previewLines.join("\n\n"), 0, 0);

			const options = [
				{
					value: "toggle",
					label: `${this.t("status")}：${enabled ? `[✓] ${this.t("enabled")}` : `[ ] ${this.t("disabled")}`}`,
				},
			];

			if (isBanHub && banEff) {
				const actionLabel = this.t(`action_${banEff.onWriteAction}`);
				options.push(
					{
						value: "ban_inject",
						label: `${this.t("promptInject")}：${banEff.injectInPrompt ? this.t("on") : this.t("off")}`,
					},
					{
						value: "ban_action",
						label: `${this.t("onWriteAction")}：${actionLabel}`,
					},
					{
						value: "ban_view",
						label: `${this.t("banWordsList")} (${banEff.words.length})`,
					},
					{
						value: "ban_edit_custom",
						label: `${this.t("editCustomBanWords")} (${banEff.customWords.length})`,
					},
				);
			} else if (isBanPreset) {
				options.push({
					value: "view",
					label: `${this.t("banWordsList")} (${detail.words.length})`,
				});
			} else {
				if (modId === "cot-language") {
					const curCode = ps.moduleOptions?.["cot-language"]?.language || ps.defaultCotLanguage || "zh-CN";
					const curMeta = getLanguageMeta(curCode);
					options.push({
						value: "cot_lang",
						label: `${this.t("cotLanguage")}：${curMeta.nativeName}`,
					});
				}
				options.push({ value: "view", label: this.t("viewFullContent") });
			}

			if (detail.editable !== false) {
				options.push({ value: "edit", label: this.t("editFile"), description: shortPath(detail.filePath) });
			}

			const picked = await this.selectMenu(detail.label, options, {
				headerNode,
				subtitle: isBanPreset ? this.t("readonlyPresetTag") : enabled ? this.t("enabled") : this.t("disabled"),
				width: "84%",
				maxHeight: "86%",
			});
			if (!picked) return;

			if (picked === "toggle") {
				this.toggleModuleId(modId);
			} else if (picked === "ban_inject" && banEff) {
				this.setBanWordsOption({ injectInPrompt: !banEff.injectInPrompt });
			} else if (picked === "ban_action" && banEff) {
				const actionPicked = await this.selectMenu(
					this.t("onWriteAction"),
					[
						{ value: "none", label: `${banEff.onWriteAction === "none" ? "● " : "  "}${this.t("action_none")}` },
						{ value: "warn", label: `${banEff.onWriteAction === "warn" ? "● " : "  "}${this.t("action_warn")}` },
						{ value: "reject", label: `${banEff.onWriteAction === "reject" ? "● " : "  "}${this.t("action_reject")}` },
					],
					{ width: "52%" },
				);
				if (actionPicked) this.setBanWordsOption({ onWriteAction: actionPicked });
			} else if (picked === "ban_view" && banEff) {
				const lines = [
					`### ${this.t("summary")}`,
					detail.summary || this.t("empty"),
					"",
					`### ${this.t("banWordsList")}（去重后共 ${banEff.words.length} 词 / ${banEff.patterns.length} 句式）`,
				];
				if (banEff.words.length > 0) {
					lines.push(
						"",
						...banEff.words.map((w) => {
							const srcs = [...(banEff.wordSources.get(w) || [])].join(" + ");
							return `- ${w}  \`${srcs}\``;
						}),
					);
				} else {
					lines.push("", this.t("empty"));
				}
				if (banEff.patterns.length > 0) {
					lines.push(
						"",
						"### 禁用句式",
						...banEff.patterns.map((p) => {
							const srcs = [...(banEff.patternSources.get(p) || [])].join(" + ");
							return `- 「${p}」  \`${srcs}\``;
						}),
					);
				}
				lines.push("", `### ${this.t("appliedContent")}`, banEff.injectInPrompt ? detail.resolvedContent : `（${this.t("promptInject")}：${this.t("off")}）`);
				await this.showPreview(detail.label, lines.join("\n"));
			} else if (picked === "ban_edit_custom" && banEff) {
				const curText = banEff.customWords.join("\n");
				const edited = await this.editTextInlineModal(this.t("editCustomBanWords"), "每行一个词，或用逗号 / 顿号分隔", curText);
				if (edited !== null) {
					const parsed = [...new Set(edited.split(/[\r\n,，、]+/).map((s) => s.trim()).filter(Boolean))];
					this.setBanWordsOption({ customWords: parsed });
					this.appendNotice(`${this.t("saved")} (${parsed.length})`, "ok");
				}
			} else if (picked === "cot_lang") {
				const curCode = ps.moduleOptions?.["cot-language"]?.language || ps.defaultCotLanguage || "zh-CN";
				const pickedLang = await this.pickLanguage(this.t("cotLanguage"), curCode);
				if (pickedLang) {
					if (!this.project.config.moduleOptions || typeof this.project.config.moduleOptions !== "object") {
						this.project.config.moduleOptions = {};
					}
					this.project.config.moduleOptions["cot-language"] = { language: pickedLang };
					saveProjectConfig(this.project.root, this.project.config);
					this.globalSettings.defaultCotLanguage = pickedLang;
					saveGlobalSettings(this.globalSettings);
				}
			} else if (picked === "view") {
				const fullMd = [
					`### ${this.t("summary")}`,
					detail.summary || this.t("empty"),
					"",
					`### ${isBanPreset ? this.t("banWordsList") : this.t("appliedContent")}`,
					detail.resolvedContent || this.t("empty"),
				].join("\n");
				await this.showPreview(detail.label, fullMd);
			} else if (picked === "edit") {
				await this.editPromptFileInteractive(detail.label, detail.filePath, detail.raw, (next) => {
					try {
						saveRawModuleJson(modId, next);
						return true;
					} catch (err) {
						this.appendNotice(`JSON 无效：${err?.message || err}`, "err");
						return false;
					}
				});
			}
		}
	}

	async editTextInlineModal(title, subtitle, initialText) {
		const ed = new this.tuiLib.Editor(this.tui, createEditorTheme(), { paddingX: 1 });
		ed.setText(initialText || "");
		const panel = makeOverlayCard(this.tuiLib, title, subtitle, ed, this.t("hintEditor"));
		return await new Promise((resolve) => {
			const overlay = this.openOverlay(panel, { width: "78%", minWidth: 48, maxHeight: "80%" });
			this.tui.setFocus(ed);
			this.tui.requestRender();

			let done = false;
			const finish = (val) => {
				if (done) return;
				done = true;
				removeListener();
				overlay.close();
				resolve(val);
			};
			ed.onSubmit = (text) => finish(text);
			const removeListener = this.tui.addInputListener((data) => {
				if (this.tuiLib.matchesKey(data, this.tuiLib.Key.ctrl("s"))) {
					finish(ed.getText());
					return { consume: true };
				}
				if (
					this.tuiLib.matchesKey(data, this.tuiLib.Key.escape) ||
					this.tuiLib.matchesKey(data, this.tuiLib.Key.ctrl("c"))
				) {
					finish(null);
					return { consume: true };
				}
				return undefined;
			});
		});
	}

	async pickLanguage(title, currentCode) {
		const curIdx = Math.max(0, LANGUAGES.findIndex((l) => l.code === currentCode));
		const items = LANGUAGES.map((l) => ({
			value: l.code,
			label: `${l.code === currentCode ? "● " : "  "}${l.nativeName}`,
			description: l.code,
		}));
		return await this.selectMenu(title, items, {
			initialIndex: curIdx,
			maxVisible: 12,
			width: "60%",
		});
	}

	async cmdPrompt() {
		while (true) {
			const ps = this.getEffectivePromptState();
			const mainList = listMainPrompts();
			const mainLabel = mainList.find((m) => m.id === ps.mainPromptId)?.label || ps.mainPromptId;
			const action = await this.selectMenu(this.t("prompt"), [
				{ value: "main", label: `${this.t("mainPreset")}：${mainLabel}` },
				{ value: "modules", label: `${this.t("modules")}：${ps.moduleIds.length}` },
				{ value: "taste", label: this.t("tastePrompt"), description: this.t("globalTag") },
				{ value: "theme", label: this.t("themePrompt"), description: this.project?.config?.name || "" },
				{ value: "preview", label: this.t("preview") },
			]);
			if (!action) return;

			if (action === "main") {
				const curIdx = Math.max(0, mainList.findIndex((m) => m.id === ps.mainPromptId));
				const picked = await this.selectMenu(
					this.t("mainPreset"),
					mainList.map((m) => ({
						value: m.id,
						label: `${m.id === ps.mainPromptId ? "● " : "  "}${m.label}`,
						description: m.description,
					})),
					{ initialIndex: curIdx },
				);
				if (picked) {
					this.project.config.mainPrompt = picked;
					saveProjectConfig(this.project.root, this.project.config);
					this.updateStatusBar();
				}
			} else if (action === "modules") {
				let cursorIndex = 0;
				while (true) {
					const curPs = this.getEffectivePromptState();
					const mods = listPromptModules();
					const curSet = new Set(curPs.moduleIds);
					const items = mods.map((m) => {
						let extra = "";
						if (m.id === "cot-language") {
							const code = curPs.moduleOptions?.["cot-language"]?.language || curPs.defaultCotLanguage || "zh-CN";
							extra = ` · ${getLanguageMeta(code).nativeName}`;
						} else if (m.type === "ban-words") {
							const eff = resolveEffectiveBanWords(curPs.moduleIds, curPs.moduleOptions);
							extra = ` · ${eff.words.length}词 · ${this.t(`action_${eff.onWriteAction}`)}`;
						} else if (m.type === "ban-words-preset") {
							extra = ` · ${m.words.length}词`;
						}
						return {
							value: m.id,
							label: `${curSet.has(m.id) ? "[✓]" : "[ ]"} ${m.label}${extra}`,
							description: m.summary || m.description,
						};
					});
					const picked = await this.selectMenu(this.t("modules"), items, {
						initialIndex: Math.min(cursorIndex, Math.max(0, items.length - 1)),
						footerHint: this.t("hintModules"),
						width: "84%",
						onKey: (data, selectList) => {
							const sel = selectList.getSelectedItem();
							if (sel) {
								const idx = items.findIndex((it) => it.value === sel.value);
								if (idx >= 0) cursorIndex = idx;
							}
							if (data === " ") {
								if (!sel) return { consume: true };
								const idx = mods.findIndex((m) => m.id === sel.value);
								if (idx >= 0) cursorIndex = idx;
								return { finish: `__toggle__:${sel.value}` };
							}
							return undefined;
						},
					});
					if (!picked) break;
					if (picked.startsWith("__toggle__:")) {
						const toggleId = picked.slice("__toggle__:".length);
						const idx = mods.findIndex((m) => m.id === toggleId);
						if (idx >= 0) cursorIndex = idx;
						this.toggleModuleId(toggleId);
						continue;
					}
					const idx = mods.findIndex((m) => m.id === picked);
					if (idx >= 0) cursorIndex = idx;
					await this.openModuleDetail(picked);
				}
			} else if (action === "taste") {
				const cur = readTastePrompt();
				await this.editPromptFileInteractive(this.t("tastePrompt"), getYoopPaths().tasteFile, cur, saveTastePrompt);
			} else if (action === "theme") {
				const themeFile = getProjectThemeFile(this.project.root);
				const cur = fs.existsSync(themeFile) ? fs.readFileSync(themeFile, "utf8") : "";
				await this.editPromptFileInteractive(this.t("themePrompt"), themeFile, cur, (next) => {
					saveProjectTheme(this.project.root, next);
					this.project.theme = next;
				});
			} else if (action === "preview") {
				const nextPs = this.getEffectivePromptState();
				const composed = composeSystemPrompt({
					mainPromptId: nextPs.mainPromptId,
					moduleIds: nextPs.moduleIds,
					moduleOptions: nextPs.moduleOptions,
					defaultCotLanguage: nextPs.defaultCotLanguage,
					themeText: nextPs.themeText,
					projectRoot: this.project.root,
				});
				await this.showPreview(this.t("systemPrompt"), composed);
			}
		}
	}

	async cmdAgents() {
		const records = this.subagentManager.getSnapshot();
		if (records.length === 0) {
			this.appendNotice("无子代理记录", "info");
			return;
		}
		const items = [
			...records.map((r) => {
				const secs = (((r.endedAt || Date.now()) - r.startedAt) / 1000).toFixed(1);
				const st =
					r.status === "running"
						? "运行中"
						: r.status === "done"
							? "完成"
							: r.status === "aborted"
								? "已中断"
								: "失败";
				return {
					value: r.id,
					label: `[${st}] ${r.role} · ${secs}s · ${r.chars}字`,
					description: (r.task || "").slice(0, 56),
				};
			}),
			{ value: "__clear__", label: "清空已完成" },
			...(this.subagentManager.hasRunning() ? [{ value: "__abort__", label: "中断全部" }] : []),
		];
		const picked = await this.selectMenu("子代理", items);
		if (!picked) return;
		if (picked === "__clear__") {
			this.subagentManager.clearFinished();
			return;
		}
		if (picked === "__abort__") {
			this.subagentManager.abortAll();
			return;
		}
		const target = records.find((r) => r.id === picked);
		if (target) {
			const header = `**${target.role}** · ${target.readOnly ? "只读" : "可写"} · \`${target.modelId}\`\n\n${target.task}\n\n---\n\n`;
			const body = target.status === "error" ? `失败：${target.error}` : target.output || "（空）";
			await this.showPreview(target.role, header + body);
		}
	}

	async cmdSetting() {
		while (true) {
			const curLang = getLanguageMeta(this.lang);
			const picked = await this.selectMenu(this.t("settings"), [
				{ value: "ui_lang", label: `${this.t("uiLanguage")}：${curLang.nativeName}` },
				{ value: "default_perm", label: `${this.t("defaultPerm")}：${this.permLabel(this.globalSettings.defaultPermission)}` },
				{ value: "auto_bash", label: `${this.t("autoBash")}：${this.globalSettings.autoAllowBash ? this.t("on") : this.t("off")}` },
				{ value: "editor", label: `${this.t("externalEditor")}：${this.globalSettings.externalEditor}` },
				{ value: "info", label: this.t("paths") },
			]);
			if (!picked) return;

			if (picked === "ui_lang") {
				const nextLang = await this.pickLanguage(this.t("uiLanguage"), this.lang);
				if (nextLang) {
					this.globalSettings.uiLanguage = nextLang;
					saveGlobalSettings(this.globalSettings);
					this.refreshAutocomplete();
					this.renderHeader();
					this.updateStatusBar();
				}
			} else if (picked === "default_perm") {
				const next = await this.selectMenu(
					this.t("defaultPerm"),
					PERMISSION_TIERS.map((tItem) => ({ value: tItem.id, label: this.permLabel(tItem.id), description: tItem.description })),
				);
				if (next) {
					this.globalSettings.defaultPermission = next;
					saveGlobalSettings(this.globalSettings);
				}
			} else if (picked === "auto_bash") {
				this.globalSettings.autoAllowBash = !this.globalSettings.autoAllowBash;
				saveGlobalSettings(this.globalSettings);
				if (this.agentHandle) this.agentHandle.syncTools();
				this.appendNotice(`${this.t("autoBash")}：${this.globalSettings.autoAllowBash ? this.t("on") : this.t("off")}`, "ok");
			} else if (picked === "editor") {
				const next = await this.promptTextInput(this.t("externalEditor"), { initialValue: this.globalSettings.externalEditor });
				if (next) {
					this.globalSettings.externalEditor = next;
					saveGlobalSettings(this.globalSettings);
				}
			} else if (picked === "info") {
				const paths = getYoopPaths();
				await this.showPreview(
					this.t("paths"),
					[
						`- ${paths.home}`,
						`- ${paths.mainPromptsDir}`,
						`- ${paths.modulesDir}`,
						`- ${paths.tasteFile}`,
						`- ${this.project?.root || "-"}`,
						`- ${this.project ? getProjectThemeFile(this.project.root) : "-"}`,
						`- ${this.agentHandle?.sessionDir || "-"}`,
					].join("\n"),
				);
			}
		}
	}

	quit() {
		this.subagentManager.abortAll();
		if (this.agentHandle) {
			try {
				this.agentHandle.session.dispose();
			} catch {
				// ignore
			}
			this.agentHandle = null;
		}
		if (this.tui && this.isRunning) {
			this.isRunning = false;
			try {
				this.tui.stop();
			} catch {
				// ignore
			}
		}
		process.exit(0);
	}
}
