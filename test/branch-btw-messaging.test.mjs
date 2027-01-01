import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const TMP_HOME = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-bbm-"));
process.env.YOOP_HOME = TMP_HOME;

const {
	allocateSessionId,
	findSessionEntryById,
	findSessionIdByFile,
	isValidSessionId,
} = await import("../dist/core/session-id.js");
const {
	deliverMailboxMessage,
	drainMailbox,
	listActiveSessions,
	registerActiveSession,
	unregisterActiveSession,
	updateActiveSession,
} = await import("../dist/core/mailbox.js");
const {
	evaluateToolPermission,
	getActiveToolNamesForTier,
} = await import("../dist/core/permissions.js");
const {
	composeSystemPrompt,
	ensureDefaultPromptFiles,
	readIdentityPrompt,
	readSubagentIdentityPrompt,
	saveRawSubagentIdentityPrompt,
} = await import("../dist/core/prompts.js");
const { getYoopPaths } = await import("../dist/core/paths.js");
const { createSendMessageToolDefinition } = await import("../dist/agent/messaging-tool.js");
const {
	exportBranchToNewSessionFile,
	readYoopSessionIdFromFile,
	YOOP_SESSION_META_TYPE,
} = await import("../dist/agent/session-fork.js");
const { MailboxWatcher } = await import("../dist/ui/mailbox-watcher.js");
const { buildYoopLaunchArgs } = await import("../dist/ui/spawn-terminal.js");
const { SLASH_COMMANDS } = await import("../dist/ui/commands.js");

test("unique session IDs allocate cleanly and persist file mappings", () => {
	const ids = new Set();
	for (let i = 0; i < 40; i++) {
		const id = allocateSessionId({
			sessionFile: path.join(TMP_HOME, `sess-${i}.jsonl`),
			projectRoot: TMP_HOME,
		});
		assert.equal(isValidSessionId(id), true);
		assert.equal(ids.has(id), false);
		ids.add(id);
	}
	const sampleFile = path.join(TMP_HOME, "sess-0.jsonl");
	const mapped = findSessionIdByFile(sampleFile);
	assert.ok(mapped);
	assert.equal(findSessionEntryById(mapped)?.sessionFile, path.resolve(sampleFile));
});

test("mailbox delivers with accurate online/offline receipts and drains atomically", () => {
	const sender = allocateSessionId({ projectRoot: TMP_HOME });
	const idlePeer = allocateSessionId({ projectRoot: TMP_HOME });
	const busyPeer = allocateSessionId({ projectRoot: TMP_HOME });
	const offlinePeer = allocateSessionId({ projectRoot: TMP_HOME });

	registerActiveSession({
		sessionId: idlePeer,
		projectRoot: TMP_HOME,
		projectName: "demo",
		busy: false,
	});
	registerActiveSession({
		sessionId: busyPeer,
		projectRoot: TMP_HOME,
		projectName: "demo",
		busy: true,
	});

	// Online idle
	const r1 = deliverMailboxMessage({ fromSessionId: sender, toSessionId: idlePeer, text: "第一条" });
	assert.equal(r1.ok, true);
	assert.equal(r1.delivered, true);
	assert.equal(r1.targetStatus, "online_idle");
	assert.match(r1.note, /在线空闲/);

	// Online busy
	const r2 = deliverMailboxMessage({ fromSessionId: sender, toSessionId: busyPeer, text: "排队消息" });
	assert.equal(r2.ok, true);
	assert.equal(r2.targetStatus, "online_busy");
	assert.match(r2.note, /在线忙碌/);

	// Offline known
	const r3 = deliverMailboxMessage({ fromSessionId: sender, toSessionId: offlinePeer, text: "离线留言" });
	assert.equal(r3.ok, true);
	assert.equal(r3.targetStatus, "offline_known");
	assert.match(r3.note, /离线/);

	// Offline unknown
	const r4 = deliverMailboxMessage({ fromSessionId: sender, toSessionId: "s-zzzzzz", text: "未知会话" });
	assert.equal(r4.ok, true);
	assert.equal(r4.targetStatus, "offline_unknown");
	assert.match(r4.note, /未在已知会话/);

	// Self send & invalid ID & empty message
	assert.equal(deliverMailboxMessage({ fromSessionId: sender, toSessionId: sender, text: "hi" }).ok, false);
	assert.equal(deliverMailboxMessage({ fromSessionId: sender, toSessionId: "bad-id", text: "hi" }).ok, false);
	assert.equal(deliverMailboxMessage({ fromSessionId: sender, toSessionId: idlePeer, text: "   " }).ok, false);

	// Drain atomically
	deliverMailboxMessage({ fromSessionId: sender, toSessionId: idlePeer, text: "第二条" });
	const drained = drainMailbox(idlePeer);
	assert.equal(drained.length, 2);
	assert.equal(drained[0].text, "第一条");
	assert.equal(drained[1].text, "第二条");
	assert.equal(drainMailbox(idlePeer).length, 0);

	// Dead PID cleanup
	registerActiveSession({
		sessionId: "s-dead01",
		projectRoot: TMP_HOME,
		projectName: "dead",
		pid: 99999999,
	});
	assert.equal(listActiveSessions().some((e) => e.sessionId === "s-dead01"), false);

	updateActiveSession(idlePeer, { busy: true });
	assert.equal(listActiveSessions().find((e) => e.sessionId === idlePeer)?.busy, true);

	unregisterActiveSession(idlePeer, process.pid);
	unregisterActiveSession(busyPeer, process.pid);
});

test("send_message obeys permission tiers (readonly blocked, ask confirmed, auto allowed) and returns explicit receipt", async () => {
	assert.equal(getActiveToolNamesForTier("readonly").includes("send_message"), false);
	assert.ok(getActiveToolNamesForTier("ask").includes("send_message"));
	assert.ok(getActiveToolNamesForTier("auto").includes("send_message"));
	assert.equal(
		evaluateToolPermission({
			toolName: "send_message",
			input: { to: "s-abc123", message: "hi" },
			tier: "readonly",
			projectRoot: TMP_HOME,
		}).action,
		"block",
	);
	assert.equal(
		evaluateToolPermission({
			toolName: "send_message",
			input: { to: "s-abc123", message: "hi" },
			tier: "ask",
			projectRoot: TMP_HOME,
		}).action,
		"confirm",
	);
	assert.deepEqual(
		evaluateToolPermission({
			toolName: "send_message",
			input: { to: "s-abc123", message: "hi" },
			tier: "auto",
			projectRoot: TMP_HOME,
		}),
		{ action: "allow" },
	);

	const selfId = allocateSessionId({ projectRoot: TMP_HOME });
	const targetId = allocateSessionId({ projectRoot: TMP_HOME });
	registerActiveSession({ sessionId: targetId, projectRoot: TMP_HOME, projectName: "p", busy: false });

	const tool = await createSendMessageToolDefinition({ getSelfSessionId: () => selfId });
	const res = await tool.execute("call-1", { to: targetId, message: "帮我查第一章人设" });
	assert.equal(res.isError, false);
	assert.match(res.content[0].text, /发送成功/);
	assert.match(res.content[0].text, new RegExp(targetId));
	assert.match(res.content[0].text, /在线空闲/);
	assert.match(res.content[0].text, /消息编号：msg-/);

	unregisterActiveSession(targetId, process.pid);
});

test("MailboxWatcher queues while busy and delivers only after user confirmation when idle", async () => {
	const sender = allocateSessionId({ projectRoot: TMP_HOME });
	const receiver = allocateSessionId({ projectRoot: TMP_HOME });
	let busy = true;
	const delivered = [];
	const notices = [];
	const confirmations = [];

	const { t: translate } = await import("../dist/core/i18n.js");
	const watcher = new MailboxWatcher({
		isBusy: () => busy,
		t: (key, vars) => translate("zh-CN", key, vars),
		confirmDelivery: async (msgs, combined) => {
			confirmations.push({ msgs, combined });
			return true;
		},
		onDeliver: (msgs, combined) => delivered.push({ msgs, combined }),
		onNotice: (msg) => notices.push(msg),
		pollIntervalMs: 60_000,
		heartbeatIntervalMs: 60_000,
	});
	watcher.start({ sessionId: receiver, projectRoot: TMP_HOME, projectName: "demo" });

	deliverMailboxMessage({ fromSessionId: sender, toSessionId: receiver, text: "请同步大纲" });
	watcher.pollNow();
	assert.equal(delivered.length, 0);
	assert.equal(notices.length, 1);
	assert.equal(confirmations.length, 0);

	busy = false;
	watcher.setBusy(false);
	await new Promise((resolve) => setTimeout(resolve, 20));
	assert.equal(confirmations.length, 1);
	assert.match(confirmations[0].combined, new RegExp(sender));
	assert.equal(delivered.length, 1);
	assert.equal(delivered[0].msgs[0].text, "请同步大纲");
	assert.match(delivered[0].combined, new RegExp(sender));

	watcher.stop();
});

test("exportBranchToNewSessionFile forks without mutating source and assigns unique ID", () => {
	const sessionDir = path.join(TMP_HOME, "sessions-fork-test");
	const sourceFile = path.join(sessionDir, "source.jsonl");
	const parentIdOld = allocateSessionId({ sessionFile: sourceFile, projectRoot: TMP_HOME });

	const fakeEntries = [
		{ type: "custom", customType: YOOP_SESSION_META_TYPE, id: "m1", parentId: null, data: { yoopSessionId: parentIdOld } },
		{ type: "message", id: "u1", parentId: "m1", message: { role: "user", content: "开头" } },
		{ type: "label", id: "l1", parentId: "u1", targetId: "u1", label: "mark" },
		{ type: "message", id: "a1", parentId: "l1", message: { role: "assistant", content: "回复一" } },
		{ type: "message", id: "u2", parentId: "a1", message: { role: "user", content: "继续" } },
	];

	const fakeSession = {
		sessionFile: sourceFile,
		sessionManager: {
			getLeafId: () => "u2",
			getHeader: () => ({ type: "session", version: 3, id: "orig-pi-id" }),
			getBranch: (fromId) => {
				if (fromId === "a1") return fakeEntries.slice(0, 4);
				return fakeEntries;
			},
		},
	};

	const forked = exportBranchToNewSessionFile({
		session: fakeSession,
		targetLeafId: "a1",
		projectRoot: TMP_HOME,
		sessionDir,
	});

	assert.notEqual(forked.yoopSessionId, parentIdOld);
	assert.equal(isValidSessionId(forked.yoopSessionId), true);
	assert.equal(forked.entryCount, 2); // u1 and a1 (m1 and l1 dropped)
	assert.equal(readYoopSessionIdFromFile(forked.sessionFile), forked.yoopSessionId);

	const rawLines = fs.readFileSync(forked.sessionFile, "utf8").trim().split("\n").map((l) => JSON.parse(l));
	assert.equal(rawLines[0].type, "session");
	assert.equal(rawLines[0].parentSession, sourceFile);
	assert.equal(rawLines[1].id, "u1");
	assert.equal(rawLines[1].parentId, null);
	assert.equal(rawLines[2].id, "a1");
	assert.equal(rawLines[2].parentId, "u1");
	assert.equal(rawLines[3].customType, YOOP_SESSION_META_TYPE);
	assert.equal(rawLines[3].data.yoopSessionId, forked.yoopSessionId);

	// Empty session fork
	const emptyFork = exportBranchToNewSessionFile({
		session: {
			sessionFile: undefined,
			sessionManager: {
				getLeafId: () => null,
				getHeader: () => ({ version: 3 }),
				getBranch: () => [],
			},
		},
		projectRoot: TMP_HOME,
		sessionDir,
	});
	assert.equal(emptyFork.entryCount, 0);
	assert.notEqual(emptyFork.yoopSessionId, forked.yoopSessionId);
});

test("subagent identity is decoupled, ships armor-break content, and supports optional hook", () => {
	ensureDefaultPromptFiles();
	const paths = getYoopPaths();
	assert.equal(fs.existsSync(paths.subagentIdentityPromptFile), true);

	const mainId = readIdentityPrompt(false);
	const subNormal = readSubagentIdentityPrompt(false);
	assert.ok(subNormal.length > 0);
	assert.notEqual(subNormal, mainId);

	// Seed ships its own uncensored armor-break identity, distinct from main identity
	const subArmor = readSubagentIdentityPrompt(true);
	assert.notEqual(subArmor, subNormal);
	assert.notEqual(subArmor, readIdentityPrompt(true));

	const subComposed = composeSystemPrompt({
		mainPromptId: "concise-free",
		isSubagent: true,
		identityArmorBreak: true,
	});
	assert.ok(subComposed.startsWith(subArmor));

	// Empty armorBreakContent falls back to normal content
	const raw = JSON.parse(fs.readFileSync(paths.subagentIdentityPromptFile, "utf8"));
	saveRawSubagentIdentityPrompt(JSON.stringify({ ...raw, armorBreakContent: "" }));
	assert.equal(readSubagentIdentityPrompt(true), subNormal);

	// Custom armorBreakContent hot-reloads immediately
	saveRawSubagentIdentityPrompt(JSON.stringify({ ...raw, armorBreakContent: "自定义子代理接口内容" }));
	assert.equal(readSubagentIdentityPrompt(true), "自定义子代理接口内容");
	assert.equal(readSubagentIdentityPrompt(false), subNormal);
});

test("buildYoopLaunchArgs includes project, session, and optional prompt-file; btw command exists", () => {
	assert.ok(SLASH_COMMANDS.includes("btw"));
	const args = buildYoopLaunchArgs({
		yoopBin: path.join(TMP_HOME, "bin", "yoop.mjs"),
		projectRoot: path.join(TMP_HOME, "proj"),
		sessionFile: path.join(TMP_HOME, "sess.jsonl"),
		promptFile: path.join(TMP_HOME, "p.txt"),
	});
	assert.ok(args.includes("--project"));
	assert.ok(args.includes("--session"));
	assert.ok(args.includes("--prompt-file"));
});
