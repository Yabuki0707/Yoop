export type LanguageCode =
	| "zh-CN"
	| "zh-TW"
	| "ja"
	| "en"
	| "vi"
	| "es"
	| "ru"
	| "ko"
	| "id"
	| "hi"
	| "bo"
	| "mn"
	| "ug"
	| "fr"
	| "th"
	| "eo"
	| "tr";

export interface LanguageMeta {
	code: LanguageCode;
	nativeName: string;
	promptName: string;
}

export type PermissionTier = "readonly" | "ask" | "auto";

export interface PermissionTierMeta {
	id: PermissionTier;
	label: string;
	description: string;
}

export interface PermissionState {
	tier: PermissionTier;
}

export type ToolPermissionVerdict =
	| { action: "allow" }
	| { action: "block"; reason: string }
	| { action: "confirm"; summary: string; target: string; toolName: "write" | "edit" | "bash" | "send_message" };

export type ThinkingLevel = "off" | "minimal" | "low" | "medium" | "high" | "xhigh" | "max";

export type ThinkingDisplayMode = "collapsed" | "expanded" | "hidden";

export type BanWordsAction = "none" | "warn" | "reject";

export type BanWordTier = "strict" | "repeat" | "frequent";

export type BanWordTierMode = "auto" | BanWordTier;

export interface TieredBanWords {
	strict: string[];
	repeat: string[];
	frequent: string[];
}

export interface BanWordHit {
	word: string;
	count: number;
	threshold: number;
	tier: BanWordTier;
	sources: string[];
}

export interface BanWordsConfig {
	injectInPrompt: boolean;
	onWriteAction: BanWordsAction;
	tierMode: BanWordTierMode;
	customWords: string[];
}

export interface EffectiveBanWords {
	isEnabled: boolean;
	injectInPrompt: boolean;
	onWriteAction: BanWordsAction;
	tierMode: BanWordTierMode;
	customWords: string[];
	activePresets: Array<{ id: string; label: string; count: number }>;
	words: string[];
	patterns: string[];
	wordSources: Map<string, Set<string>>;
	wordTiers: Map<string, BanWordTier>;
	patternSources: Map<string, Set<string>>;
}

export interface ModuleOptions {
	"hard-ban-words"?: Partial<BanWordsConfig> | undefined;
	"cot-language"?: { language?: LanguageCode | undefined } | undefined;
	[key: string]: Record<string, unknown> | undefined;
}

export interface GlobalSettings {
	uiLanguage: LanguageCode;
	defaultCotLanguage: LanguageCode;
	defaultMainPrompt: string;
	defaultModules: string[];
	defaultPermission: PermissionTier;
	defaultProvider?: string | undefined;
	defaultModel?: string | undefined;
	subagentProvider?: string | undefined;
	subagentModel?: string | undefined;
	fallbackProvider?: string | undefined;
	fallbackModel?: string | undefined;
	disabledSkills?: string[] | undefined;
	defaultThinkingLevel: ThinkingLevel;
	thinkingDisplay: ThinkingDisplayMode;
	autoCleanThinking: boolean;
	identityArmorBreak: boolean;
	externalEditor: string;
}

export interface ProjectConfig {
	name: string;
	createdAt?: string | undefined;
	mainPrompt: string | null;
	modules: string[] | null;
	moduleOptions?: ModuleOptions | undefined;
}

export interface LoadedProject {
	root: string;
	metaDir: string;
	configFile: string;
	themeFile: string;
	config: ProjectConfig;
	theme: string;
}

export interface YoopPaths {
	home: string;
	agentDir: string;
	promptsDir: string;
	identityPromptFile: string;
	subagentIdentityPromptFile: string;
	craftBasePromptFile: string;
	mainPromptsDir: string;
	modulesDir: string;
	skillsDir: string;
	tasteFile: string;
	settingsFile: string;
	recentFile: string;
	sessionsDir: string;
	sessionIndexFile: string;
	activeSessionsDir: string;
	mailboxDir: string;
	tmpDir: string;
	hooksFile: string;
	hookScriptsDir: string;
	trustedProjectsFile: string;
	seedStateFile: string;
}

export interface SessionIndexEntry {
	sessionId: string;
	sessionFile?: string | undefined;
	projectRoot?: string | undefined;
	createdAt: string;
}

export interface ActiveSessionEntry {
	sessionId: string;
	pid: number;
	projectRoot: string;
	projectName: string;
	sessionFile?: string | undefined;
	busy: boolean;
	startedAt: number;
	updatedAt: number;
}

export type SessionOnlineStatus =
	| "online_idle"
	| "online_busy"
	| "offline_known"
	| "offline_unknown";

export interface MailboxMessage {
	id: string;
	fromSessionId: string;
	toSessionId: string;
	text: string;
	createdAt: number;
}

export interface SendMessageReceipt {
	ok: boolean;
	delivered: boolean;
	messageId: string;
	fromSessionId: string;
	toSessionId: string;
	targetStatus: SessionOnlineStatus;
	note: string;
}

export type SkillSource = "project" | "global" | "shared";

export interface SkillRecord {
	name: string;
	description: string;
	filePath: string;
	baseDir: string;
	source: SkillSource;
	readOnly: boolean;
	disableModelInvocation: boolean;
}

export interface ContentFingerprint {
	hash: string;
	tag: string;
	bytes: number;
	lines: number;
}

export interface FileFingerprintEntry extends ContentFingerprint {
	mtimeMs: number;
	recordedAt: number;
}

export type FingerprintCheckResult =
	| { ok: true; isNew: boolean; tag?: string | undefined }
	| {
			ok: false;
			code: "MISSING" | "UNREAD" | "STALE";
			reason: string;
			expectedTag?: string | undefined;
			liveTag?: string | undefined;
	  };

export interface MainPromptPreset {
	id: string;
	label: string;
	description: string;
	content: string;
	useBase: boolean;
	order: number;
	filePath: string;
}

export type PromptModuleType = "prompt" | "ban-words" | "ban-words-preset";

export interface PromptModule {
	id: string;
	label: string;
	summary: string;
	description: string;
	order: number;
	editable: boolean;
	type: PromptModuleType;
	target: string | null;
	content: string;
	words: string[];
	tieredWords: TieredBanWords;
	patterns: string[];
	defaultOptions: Record<string, unknown>;
	filePath: string;
}

export interface ModuleDetail extends PromptModule {
	raw: string;
	resolvedContent: string;
}

export interface PromptState {
	mainPromptId: string;
	moduleIds: string[];
	moduleOptions: ModuleOptions;
	defaultCotLanguage: LanguageCode;
	themeText: string;
	identityArmorBreak?: boolean | undefined;
	disabledSkills?: string[] | undefined;
}

export interface ModelRef {
	provider: string;
	id: string;
}

export type SubagentStatus = "running" | "done" | "error" | "aborted";

export interface SubagentRecordSnapshot {
	id: string;
	role: string;
	task: string;
	mainPrompt: string;
	readOnly: boolean;
	modelId: string;
	status: SubagentStatus;
	startedAt: number;
	endedAt: number | null;
	currentTool: string;
	preview: string;
	chars: number;
	output: string;
	error: string;
}
