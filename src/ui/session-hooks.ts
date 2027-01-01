import { listHooksByScope, runHooksForEvent } from "../core/hooks.js";
import type { TranslateFn } from "../core/i18n.js";
import { isProjectHooksTrusted, trustProjectHooks } from "../core/project-trust.js";
import type { LoadedProject, PermissionTier } from "../core/types.js";
import type { OverlayManager } from "./overlays.js";

export type SessionHookNoticeFn = (msg: string, level?: "info" | "ok" | "warn" | "err") => void;

export async function ensureProjectHooksTrusted(
	project: LoadedProject,
	overlays: OverlayManager | null,
	t: TranslateFn,
	appendNotice: SessionHookNoticeFn,
): Promise<void> {
	if (isProjectHooksTrusted(project.root)) return;
	const enabled = listHooksByScope("project", project.root).filter((entry) => entry.rule.enabled !== false);
	if (enabled.length === 0 || !overlays) return;
	const approved = await overlays.confirmDialog(
		t("hooksTrustTitle"),
		t("hooksTrustDetail", { root: project.root, count: enabled.length }),
	);
	if (approved) {
		trustProjectHooks(project.root);
		appendNotice(t("hookTrustedNotice", { root: project.root }), "ok");
	} else {
		appendNotice(t("hooksUntrustedNotice"), "warn");
	}
}

export function emitSessionLifecycleHook(params: {
	event: "session_start" | "turn_end" | "session_end";
	projectRoot: string | null;
	sessionId: string | null;
	permissionTier: PermissionTier;
	appendNotice: SessionHookNoticeFn;
}): void {
	if (!params.projectRoot || !params.sessionId) return;
	const res = runHooksForEvent(
		{ event: params.event, projectRoot: params.projectRoot, sessionId: params.sessionId },
		{ permissionTier: params.permissionTier },
	);
	for (const msg of res.messages) params.appendNotice(`[Hook] ${msg}`, "info");
}
