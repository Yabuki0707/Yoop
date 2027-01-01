import path from "node:path";
import type { CheckpointStore } from "../core/checkpoints.js";
import { getMutationPayloadText, previewMutationDiff, type DiffPreviewResult } from "../core/diff.js";
import { invalidateProjectFileIndex } from "../core/file-index.js";
import { FILE_FINGERPRINT_PREFIX, FILE_FINGERPRINT_UPDATED_PREFIX, type FileFingerprintStore } from "../core/fingerprint.js";
import { runHooksForEvent } from "../core/hooks.js";
import { evaluateToolPermission, resolveToolPath } from "../core/permissions.js";
import { isPathInside } from "../core/project.js";
import { scanTextForBanWordHitsWithEffective } from "../core/ban-words.js";
import { formatBanWordHitsText, hasActiveBanWords, resolveEffectiveBanWords } from "../core/prompts.js";
import { getAllowedSkillReadRoots } from "../core/skills.js";
import type { EffectiveBanWords, PermissionState, PromptState } from "../core/types.js";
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
	diffPreview?: DiffPreviewResult | null | undefined;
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
	getSessionId?: (() => string) | undefined;
	fingerprintStore: FileFingerprintStore | null;
	checkpointStore?: CheckpointStore | null | undefined;
	onConfirmWrite: (req: ConfirmWriteRequest) => Promise<boolean>;
	confirmPrefix?: string | undefined;
	rejectReasonBuilder?: ((target: string) => string) | undefined;
	onFingerprintEvent?: ((ev: FingerprintGuardEvent) => void) | undefined;
	onBanWordsWarning?: ((ev: BanWordsWarningEvent) => void) | undefined;
}

function resolveBanWordsForGuard(ps: PromptState): EffectiveBanWords | null {
	if (!hasActiveBanWords(ps.moduleIds)) return null;
	const eff = resolveEffectiveBanWords(ps.moduleIds, ps.moduleOptions);
	return eff.isEnabled ? eff : null;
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
	const target = resolveToolPath(event.input?.path, ctx.projectRoot);
	const relPath = target ? path.relative(path.resolve(ctx.projectRoot), target).replace(/\\/g, "/") : undefined;

	if (toolName === "write" || toolName === "edit") {
		if (target && ctx.fingerprintStore) {
			const fpCheck = ctx.fingerprintStore.checkBeforeMutation(target, toolName);
			if (!fpCheck.ok) {
				ctx.onFingerprintEvent?.({ type: fpCheck.code, path: target, reason: fpCheck.reason });
				return { block: true, reason: fpCheck.reason };
			}
		}

		const ps = ctx.getPromptState();
		const banEff = resolveBanWordsForGuard(ps);
		if (banEff && banEff.onWriteAction === "reject") {
			const payloadText = getMutationPayloadText(toolName, event.input);
			const hits = scanTextForBanWordHitsWithEffective(payloadText, banEff);
			if (hits.length > 0) {
				const detail = formatBanWordHitsText(hits);
				return {
					block: true,
					reason: `写后禁词检测未通过，已打回重写：${detail}。请避开或减少这些词句后重新提交。`,
				};
			}
		}
	}

	const preHook = runHooksForEvent(
		{
			event: "pre_tool_use",
			projectRoot: ctx.projectRoot,
			sessionId: ctx.getSessionId?.(),
			toolName,
			filePath: target ?? undefined,
			relPath,
			input: event.input,
		},
		{ permissionTier: perm.tier },
	);
	if (preHook.blocked) {
		return { block: true, reason: preHook.blockReason || "被 pre_tool_use Hook 拦截" };
	}

	if (verdict.action === "confirm") {
		const summary = ctx.confirmPrefix ? `${ctx.confirmPrefix}${verdict.summary}` : verdict.summary;
		const diffPreview =
			(toolName === "write" || toolName === "edit") && target
				? previewMutationDiff(toolName, target, event.input)
				: null;
		const approved = await ctx.onConfirmWrite({
			toolName: event.toolName,
			input: event.input ?? {},
			summary,
			target: verdict.target,
			diffPreview,
		});
		if (!approved) {
			const defaultReason =
				verdict.toolName === "bash"
					? `作者拒绝了命令执行（${verdict.target}）。`
					: verdict.toolName === "send_message"
						? `作者拒绝了发送跨会话消息（${verdict.target}）。`
						: `作者拒绝了此次文件修改（${verdict.target}）。`;
			const reason = ctx.rejectReasonBuilder
				? ctx.rejectReasonBuilder(verdict.target)
				: defaultReason;
			return { block: true, reason };
		}
	}

	if ((toolName === "write" || toolName === "edit") && target && ctx.checkpointStore) {
		ctx.checkpointStore.capture(target, toolName, `${toolName} ${relPath || path.basename(target)}`);
	}

	return undefined;
}

export async function evaluateToolResultGuard(
	event: PiToolResultEvent,
	ctx: ToolGuardContext,
): Promise<{ content: PiContentPart[] } | undefined> {
	const toolName = String(event.toolName || "").toLowerCase();
	const target = resolveToolPath(event.input?.path, ctx.projectRoot);
	const relPath = target ? path.relative(path.resolve(ctx.projectRoot), target).replace(/\\/g, "/") : undefined;
	const perm = ctx.getPermissionState();
	const extra: string[] = [];

	if (!event.isError && (toolName === "write" || toolName === "edit" || toolName === "bash")) {
		invalidateProjectFileIndex(ctx.projectRoot);
	}

	if (!event.isError && ctx.fingerprintStore && target) {
		if (toolName === "read") {
			if (isPathInside(target, ctx.projectRoot)) {
				const entry = ctx.fingerprintStore.recordFromDisk(target);
				if (entry) extra.push(`${FILE_FINGERPRINT_PREFIX} ${entry.tag} · ${entry.lines} 行]`);
			}
		} else if (toolName === "write" || toolName === "edit") {
			const entry = ctx.fingerprintStore.recordFromDisk(target);
			const ps = ctx.getPromptState();
			const banEff = resolveBanWordsForGuard(ps);
			if (entry) extra.push(`${FILE_FINGERPRINT_UPDATED_PREFIX} ${entry.tag}]`);
			if (banEff && banEff.onWriteAction === "warn") {
				const payloadText = getMutationPayloadText(toolName, event.input);
				const hits = scanTextForBanWordHitsWithEffective(payloadText, banEff);
				if (hits.length > 0) {
					extra.push(`[禁词提醒: 命中 ${formatBanWordHitsText(hits)}]`);
					ctx.onBanWordsWarning?.({ path: target, hits: hits.map((h) => h.word) });
				}
			}
		}
	}

	const postTool = runHooksForEvent(
		{
			event: "post_tool_use",
			projectRoot: ctx.projectRoot,
			sessionId: ctx.getSessionId?.(),
			toolName,
			filePath: target ?? undefined,
			relPath,
			input: event.input,
			isError: event.isError,
		},
		{ permissionTier: perm.tier },
	);
	for (const m of postTool.messages) extra.push(`[Hook] ${m}`);

	if (!event.isError && (toolName === "write" || toolName === "edit") && target) {
		const postWrite = runHooksForEvent(
			{
				event: "post_write",
				projectRoot: ctx.projectRoot,
				sessionId: ctx.getSessionId?.(),
				toolName,
				filePath: target,
				relPath,
				input: event.input,
			},
			{ permissionTier: perm.tier },
		);
		for (const m of postWrite.messages) extra.push(`[Hook:post_write] ${m}`);
	}

	if (!event.isError && (toolName === "write" || toolName === "edit") && target && ctx.checkpointStore) {
		ctx.checkpointStore.markAfterMutation(target);
	}

	if (extra.length > 0 && Array.isArray(event.content)) {
		return {
			content: [...event.content, { type: "text", text: `\n${extra.join("\n")}` }],
		};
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
