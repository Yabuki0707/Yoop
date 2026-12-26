import type { FileFingerprintStore } from "../core/fingerprint.js";
import { evaluateToolPermission, resolveToolPath } from "../core/permissions.js";
import { isPathInside } from "../core/project.js";
import { resolveEffectiveBanWords, scanTextForBanWordHits, formatBanWordHitsText } from "../core/prompts.js";
import { getAllowedSkillReadRoots } from "../core/skills.js";
import type { PermissionState, PromptState } from "../core/types.js";
import type {
	PiContentPart,
	PiExtensionApi,
	PiExtensionFactory,
	PiToolCallEvent,
	PiToolResultEvent,
} from "./pi-bridge.js";

export interface ConfirmWriteRequest {
	toolName: string;
	input: Record<string, unknown>;
	summary: string;
	target: string;
}

export interface FingerprintGuardEvent {
	type: "MISSING" | "UNREAD" | "STALE";
	path: string;
	reason: string;
}

export interface BanWordsWarningEvent {
	path: string;
	hits: string[];
}

export interface ToolGuardContext {
	projectRoot: string;
	buildSystemPrompt: () => string;
	getPermissionState: () => PermissionState;
	getPromptState: () => PromptState;
	fingerprintStore: FileFingerprintStore | null;
	onConfirmWrite: (req: ConfirmWriteRequest) => Promise<boolean>;
	confirmPrefix?: string | undefined;
	rejectReasonBuilder?: ((target: string) => string) | undefined;
	onFingerprintEvent?: ((ev: FingerprintGuardEvent) => void) | undefined;
	onBanWordsWarning?: ((ev: BanWordsWarningEvent) => void) | undefined;
}

function getMutationPayloadText(toolName: string, input: Record<string, unknown> | undefined): string {
	if (!input) return "";
	const raw = toolName === "write" ? input.content : input.newText;
	return typeof raw === "string" ? raw : String(raw ?? "");
}

export async function evaluateToolCallGuard(
	event: PiToolCallEvent,
	ctx: ToolGuardContext,
): Promise<{ block: true; reason: string } | undefined> {
	const perm = ctx.getPermissionState();
	const verdict = evaluateToolPermission({
		toolName: event.toolName,
		input: event.input,
		tier: perm.tier,
		projectRoot: ctx.projectRoot,
		extraReadRoots: getAllowedSkillReadRoots(ctx.projectRoot),
	});
	if (verdict.action === "block") {
		return { block: true, reason: verdict.reason };
	}

	const toolName = String(event.toolName || "").toLowerCase();
	if (toolName === "write" || toolName === "edit") {
		const target = resolveToolPath(event.input?.path, ctx.projectRoot);
		if (target && ctx.fingerprintStore) {
			const fpCheck = ctx.fingerprintStore.checkBeforeMutation(target, toolName);
			if (!fpCheck.ok) {
				ctx.onFingerprintEvent?.({ type: fpCheck.code, path: target, reason: fpCheck.reason });
				return { block: true, reason: fpCheck.reason };
			}
		}

		const ps = ctx.getPromptState();
		const banEff = resolveEffectiveBanWords(ps.moduleIds, ps.moduleOptions);
		if (banEff.isEnabled && banEff.onWriteAction === "reject") {
			const payloadText = getMutationPayloadText(toolName, event.input);
			const hits = scanTextForBanWordHits(payloadText, ps.moduleIds, ps.moduleOptions);
			if (hits.length > 0) {
				const detail = formatBanWordHitsText(hits);
				return {
					block: true,
					reason: `写后禁词检测未通过，已打回重写：${detail}。请避开或减少这些词句后重新提交。`,
				};
			}
		}
	}

	if (verdict.action === "confirm") {
		const summary = ctx.confirmPrefix ? `${ctx.confirmPrefix}${verdict.summary}` : verdict.summary;
		const approved = await ctx.onConfirmWrite({
			toolName: event.toolName,
			input: event.input ?? {},
			summary,
			target: verdict.target,
		});
		if (!approved) {
			const defaultReason =
				verdict.toolName === "bash"
					? `作者拒绝了命令执行（${verdict.target}）。`
					: `作者拒绝了此次文件修改（${verdict.target}）。`;
			const reason = ctx.rejectReasonBuilder
				? ctx.rejectReasonBuilder(verdict.target)
				: defaultReason;
			return { block: true, reason };
		}
	}

	return undefined;
}

export async function evaluateToolResultGuard(
	event: PiToolResultEvent,
	ctx: ToolGuardContext,
): Promise<{ content: PiContentPart[] } | undefined> {
	if (event.isError || !ctx.fingerprintStore) return undefined;
	const toolName = String(event.toolName || "").toLowerCase();
	const target = resolveToolPath(event.input?.path, ctx.projectRoot);
	if (!target) return undefined;

	if (toolName === "read") {
		if (!isPathInside(target, ctx.projectRoot)) return undefined;
		const entry = ctx.fingerprintStore.recordFromDisk(target);
		if (entry && Array.isArray(event.content)) {
			return {
				content: [...event.content, { type: "text", text: `\n[文件指纹: ${entry.tag} · ${entry.lines} 行]` }],
			};
		}
		return undefined;
	}

	if (toolName === "write" || toolName === "edit") {
		const entry = ctx.fingerprintStore.recordFromDisk(target);
		const ps = ctx.getPromptState();
		const banEff = resolveEffectiveBanWords(ps.moduleIds, ps.moduleOptions);
		const extra: string[] = [];
		if (entry) extra.push(`[文件指纹已更新: ${entry.tag}]`);
		if (banEff.isEnabled && banEff.onWriteAction === "warn") {
			const payloadText = getMutationPayloadText(toolName, event.input);
			const hits = scanTextForBanWordHits(payloadText, ps.moduleIds, ps.moduleOptions);
			if (hits.length > 0) {
				extra.push(`[禁词提醒: 命中 ${formatBanWordHitsText(hits)}]`);
				ctx.onBanWordsWarning?.({ path: target, hits: hits.map((h) => h.word) });
			}
		}
		if (extra.length > 0 && Array.isArray(event.content)) {
			return {
				content: [...event.content, { type: "text", text: `\n${extra.join("\n")}` }],
			};
		}
	}

	return undefined;
}

export function createYoopToolGuardExtension(ctx: ToolGuardContext): PiExtensionFactory {
	return (extApi: PiExtensionApi): void => {
		extApi.on("before_agent_start", async () => ({
			systemPrompt: ctx.buildSystemPrompt(),
		}));
		extApi.on("tool_call", async (event) => evaluateToolCallGuard(event, ctx));
		extApi.on("tool_result", async (event) => evaluateToolResultGuard(event, ctx));
	};
}
