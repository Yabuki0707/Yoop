import { listMainPrompts } from "../core/prompts.js";
import type { GlobalSettings, LoadedProject, PromptState } from "../core/types.js";
import { readEffectivePromptState } from "./session-actions.js";

export interface PromptStateSnapshot {
	state: PromptState;
	mainPromptLabel: string;
}

export class PromptStateCache {
	private cached: { key: string; themeRef: string; snapshot: PromptStateSnapshot } | null = null;

	constructor(
		private readonly getProject: () => LoadedProject | null,
		private readonly getSettings: () => GlobalSettings,
	) {}

	invalidate(): void {
		this.cached = null;
	}

	get(): PromptStateSnapshot {
		const project = this.getProject();
		const settings = this.getSettings();
		const key = JSON.stringify({
			root: project?.root ?? "",
			mainPrompt: project?.config.mainPrompt ?? null,
			modules: project?.config.modules ?? null,
			moduleOptions: project?.config.moduleOptions ?? {},
			defaultMainPrompt: settings.defaultMainPrompt,
			defaultModules: settings.defaultModules,
			defaultCotLanguage: settings.defaultCotLanguage,
			identityArmorBreak: settings.identityArmorBreak ?? false,
			disabledSkills: settings.disabledSkills ?? [],
		});
		const themeRef = project?.theme ?? "";
		if (this.cached && this.cached.key === key && this.cached.themeRef === themeRef) {
			return this.cached.snapshot;
		}
		const state = readEffectivePromptState(project, settings);
		const mainPromptLabel = listMainPrompts().find((m) => m.id === state.mainPromptId)?.label ?? state.mainPromptId;
		const snapshot: PromptStateSnapshot = { state, mainPromptLabel };
		this.cached = { key, themeRef, snapshot };
		return snapshot;
	}
}
