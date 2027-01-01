import type { PiModelRuntime, PiTuiModule } from "../../agent/pi-bridge.js";
import type { YoopSessionHandle } from "../../agent/session.js";
import type { SubagentManager } from "../../agent/subagents.js";
import type { I18nKey, TranslateVars } from "../../core/i18n.js";
import type {
	GlobalSettings,
	LanguageCode,
	LoadedProject,
	ModelRef,
	PermissionState,
	PermissionTier,
	PromptState,
	ThinkingDisplayMode,
} from "../../core/types.js";
import type { OverlayManager } from "../overlays.js";

export interface MenuContext {
	readonly tuiLib: PiTuiModule;
	readonly overlays: OverlayManager;
	readonly globalSettings: GlobalSettings;
	readonly subagentManager: SubagentManager;
	getProject(): LoadedProject | null;
	setProject(project: LoadedProject): void;
	getAgentHandle(): YoopSessionHandle | null;
	getModelRuntime(): PiModelRuntime | null;
	getAvailableModels(): ModelRef[];
	setAvailableModels(models: ModelRef[]): void;
	getLang(): LanguageCode;
	t(key: I18nKey, vars?: TranslateVars): string;
	permLabel(tier: PermissionTier): string;
	getEffectivePromptState(): PromptState;
	getEffectivePermissionState(): PermissionState;
	appendNotice(msg: string, level?: "info" | "ok" | "warn" | "err"): void;
	updateStatusBar(): void;
	refreshAutocomplete(): void;
	renderHeader(): void;
	applyThinkingDisplay?(mode: ThinkingDisplayMode): void;
}
