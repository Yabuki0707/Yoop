import {
	drainMailbox,
	registerActiveSession,
	unregisterActiveSession,
	updateActiveSession,
} from "../core/mailbox.js";
import type { MailboxMessage } from "../core/types.js";

export function formatIncomingMailboxPrompt(messages: readonly MailboxMessage[]): string {
	return messages
		.map(
			(m) =>
				`[跨会话消息 · 来自会话 ${m.fromSessionId}]\n${m.text}\n\n（如需回复，请使用 send_message 工具发回 ${m.fromSessionId}）`,
		)
		.join("\n\n---\n\n");
}

export interface MailboxWatcherOptions {
	isBusy: () => boolean;
	onDeliver: (messages: MailboxMessage[], combinedPrompt: string) => void;
	onNotice?: ((msg: string, level: "info" | "ok" | "warn" | "err") => void) | undefined;
	pollIntervalMs?: number | undefined;
	heartbeatIntervalMs?: number | undefined;
}

export class MailboxWatcher {
	private sessionId: string | null = null;
	private pollTimer: ReturnType<typeof setInterval> | null = null;
	private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
	private pending: MailboxMessage[] = [];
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
		const incoming = drainMailbox(this.sessionId);
		if (incoming.length > 0) {
			this.pending.push(...incoming);
			if (this.opts.isBusy()) {
				const senders = [...new Set(incoming.map((m) => m.fromSessionId))].join("、");
				this.opts.onNotice?.(`收到来自 ${senders} 的 ${incoming.length} 条新消息，当前轮次结束后自动处理`, "info");
			}
		}
		this.flushIfIdle();
	}

	flushIfIdle(): void {
		if (this.pending.length === 0 || this.opts.isBusy()) return;
		const batch = this.pending.splice(0, this.pending.length);
		const combined = formatIncomingMailboxPrompt(batch);
		this.opts.onDeliver(batch, combined);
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
		this.pending = [];
	}
}
