import type { TranslateFn } from "../core/i18n.js";
import {
	acknowledgeMailboxMessages,
	listMailboxMessages,
	registerActiveSession,
	unregisterActiveSession,
	updateActiveSession,
} from "../core/mailbox.js";
import type { MailboxMessage } from "../core/types.js";

export function formatIncomingMailboxPrompt(messages: readonly MailboxMessage[], t: TranslateFn): string {
	return messages
		.map((m) => t("mailboxIncomingPrompt", { from: m.fromSessionId, text: m.text }))
		.join("\n\n---\n\n");
}

export interface MailboxWatcherOptions {
	isBusy: () => boolean;
	confirmDelivery: (messages: MailboxMessage[], combinedPrompt: string) => Promise<boolean>;
	onDeliver: (messages: MailboxMessage[], combinedPrompt: string) => void;
	onNotice?: ((msg: string, level: "info" | "ok" | "warn" | "err") => void) | undefined;
	t: TranslateFn;
	pollIntervalMs?: number | undefined;
	heartbeatIntervalMs?: number | undefined;
}

export class MailboxWatcher {
	private sessionId: string | null = null;
	private pollTimer: ReturnType<typeof setInterval> | null = null;
	private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
	private confirming = false;
	private confirmSeq = 0;
	private readonly notifiedIds = new Set<string>();
	private readonly opts: MailboxWatcherOptions;

	constructor(opts: MailboxWatcherOptions) {
		this.opts = opts;
	}

	start(params: {
		sessionId: string;
		projectRoot: string;
		projectName: string;
		sessionFile?: string | undefined;
	}): void {
		this.stop();
		this.sessionId = params.sessionId;
		registerActiveSession({
			sessionId: params.sessionId,
			projectRoot: params.projectRoot,
			projectName: params.projectName,
			sessionFile: params.sessionFile,
			busy: this.opts.isBusy(),
		});

		const pollMs = this.opts.pollIntervalMs ?? 1000;
		const hbMs = this.opts.heartbeatIntervalMs ?? 5000;

		this.pollTimer = setInterval(() => this.pollNow(), pollMs);
		if (typeof this.pollTimer.unref === "function") this.pollTimer.unref();

		this.heartbeatTimer = setInterval(() => {
			if (this.sessionId) updateActiveSession(this.sessionId, { busy: this.opts.isBusy() });
		}, hbMs);
		if (typeof this.heartbeatTimer.unref === "function") this.heartbeatTimer.unref();

		this.pollNow();
	}

	setBusy(busy: boolean): void {
		if (this.sessionId) updateActiveSession(this.sessionId, { busy });
		if (!busy) this.flushIfIdle();
	}

	pollNow(): void {
		if (!this.sessionId) return;
		if (this.opts.isBusy()) {
			const incoming = listMailboxMessages(this.sessionId);
			const unseen = incoming.filter((m) => !this.notifiedIds.has(m.id));
			if (unseen.length > 0) {
				for (const m of unseen) this.notifiedIds.add(m.id);
				const senders = [...new Set(unseen.map((m) => m.fromSessionId))].join(this.opts.t("listSep"));
				this.opts.onNotice?.(this.opts.t("mailboxNewMessages", { senders, count: unseen.length }), "info");
			}
			return;
		}
		this.flushIfIdle();
	}

	flushIfIdle(): void {
		if (!this.sessionId || this.opts.isBusy() || this.confirming) return;
		const sessionId = this.sessionId;
		const batch = listMailboxMessages(sessionId);
		if (batch.length === 0) return;
		const combined = formatIncomingMailboxPrompt(batch, this.opts.t);
		const senders = [...new Set(batch.map((m) => m.fromSessionId))].join(this.opts.t("listSep"));
		const seq = ++this.confirmSeq;
		this.confirming = true;
		let failed = false;
		let confirmation: Promise<boolean>;
		try {
			confirmation = this.opts.confirmDelivery(batch, combined);
		} catch {
			this.confirming = false;
			this.opts.onNotice?.(this.opts.t("mailboxConfirmFailed", { senders }), "warn");
			return;
		}
		void confirmation
			.then((approved) => {
				if (this.sessionId !== sessionId || this.confirmSeq !== seq) return;
				const ids = batch.map((m) => m.id);
				acknowledgeMailboxMessages(sessionId, ids);
				for (const id of ids) this.notifiedIds.delete(id);
				if (approved) {
					this.opts.onDeliver(batch, combined);
				} else {
					this.opts.onNotice?.(this.opts.t("mailboxRejected", { senders, count: batch.length }), "info");
				}
			})
			.catch(() => {
				failed = true;
				if (this.sessionId === sessionId && this.confirmSeq === seq) {
					this.opts.onNotice?.(this.opts.t("mailboxConfirmFailed", { senders }), "warn");
				}
			})
			.finally(() => {
				if (this.confirmSeq !== seq) return;
				this.confirming = false;
				if (!failed && this.sessionId === sessionId) this.flushIfIdle();
			});
	}

	stop(): void {
		if (this.pollTimer) {
			clearInterval(this.pollTimer);
			this.pollTimer = null;
		}
		if (this.heartbeatTimer) {
			clearInterval(this.heartbeatTimer);
			this.heartbeatTimer = null;
		}
		if (this.sessionId) {
			unregisterActiveSession(this.sessionId, process.pid);
			this.sessionId = null;
		}
		this.confirmSeq++;
		this.confirming = false;
		this.notifiedIds.clear();
	}
}
