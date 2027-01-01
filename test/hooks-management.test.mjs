import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
	addHookRule,
	deleteHookRule,
	getHooksFilePath,
	listAllHooks,
	loadHooks,
	moveHookRuleScope,
	readHooksJsonRaw,
	runHooksForEvent,
	saveHooksJsonRaw,
	testRunSingleHook,
	toggleHookRule,
	updateHookRule,
} from "../dist/core/hooks.js";
import {
	buildHookRuleFromPreset,
	ensureDefaultHookScripts,
	findPresetForRule,
	HOOK_PRESETS,
} from "../dist/core/hook-presets.js";
import { trustProjectHooks } from "../dist/core/project-trust.js";
import { SLASH_COMMANDS } from "../dist/ui/commands.js";

function withTempEnv(fn) {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-hooks-test-"));
	const home = path.join(root, "home");
	const project = path.join(root, "book");
	fs.mkdirSync(home, { recursive: true });
	fs.mkdirSync(path.join(project, ".yoop"), { recursive: true });
	const prevHome = process.env.YOOP_HOME;
	process.env.YOOP_HOME = home;
	trustProjectHooks(project);
	try {
		return fn({ root, home, project });
	} finally {
		if (prevHome === undefined) delete process.env.YOOP_HOME;
		else process.env.YOOP_HOME = prevHome;
		fs.rmSync(root, { recursive: true, force: true });
	}
}

test("SLASH_COMMANDS exposes /hooks entry", () => {
	assert.ok(SLASH_COMMANDS.includes("hooks"));
});

test("hooks CRUD: add, toggle, update, move scope, delete, and raw JSON validation", () => {
	withTempEnv(({ project }) => {
		const added = addHookRule("project", project, {
			name: "测试钩子",
			event: "post_write",
			matcher: "*.md",
			command: `node -e "console.log('ok')"`,
			timeoutMs: 4000,
			enabled: true,
		});
		assert.equal(added.scope, "project");
		assert.equal(added.index, 0);
		assert.equal(listAllHooks(project).length, 1);
		assert.equal(loadHooks(project).length, 1);

		// Disable keeps entry in listAllHooks but hides from loadHooks
		const afterDisable = toggleHookRule("project", project, 0);
		assert.equal(afterDisable, false);
		assert.equal(listAllHooks(project).length, 1);
		assert.equal(listAllHooks(project)[0].rule.enabled, false);
		assert.equal(loadHooks(project).length, 0);

		// Re-enable & update
		assert.equal(toggleHookRule("project", project, 0), true);
		const updated = updateHookRule("project", project, 0, {
			name: "改名钩子",
			matcher: "*.md|*.txt",
			timeoutMs: 6000,
		});
		assert.equal(updated.name, "改名钩子");
		assert.equal(updated.matcher, "*.md|*.txt");
		assert.equal(updated.timeoutMs, 6000);

		// Move from project -> global
		const moved = moveHookRuleScope("project", project, 0);
		assert.equal(moved.scope, "global");
		assert.equal(listAllHooks(project).length, 1);
		assert.equal(listAllHooks(project)[0].scope, "global");

		// Raw JSON validation rejects bad input without clobbering file
		const globalFile = getHooksFilePath("global", project);
		const beforeRaw = readHooksJsonRaw(globalFile);
		assert.throws(() => saveHooksJsonRaw(globalFile, "{bad json"), /./);
		assert.throws(() => saveHooksJsonRaw(globalFile, JSON.stringify({ hooks: [{ event: "bad", command: "x" }] })), /无效/);
		assert.equal(readHooksJsonRaw(globalFile), beforeRaw);

		// Delete
		deleteHookRule("global", project, 0);
		assert.equal(listAllHooks(project).length, 0);
	});
});

test("preset hook: post-write-stats-prompt reminds AI on chapters and stays silent on .yoop/", () => {
	withTempEnv(({ project }) => {
		assert.equal(HOOK_PRESETS.length, 4);
		ensureDefaultHookScripts();
		const rule = buildHookRuleFromPreset("post-write-stats-prompt");
		assert.equal(findPresetForRule(rule)?.id, "post-write-stats-prompt");
		addHookRule("project", project, rule);

		const chapter = path.join(project, "第1章.md");
		fs.writeFileSync(chapter, "雨下了一整夜。\n", "utf8");

		const resChapter = runHooksForEvent({
			event: "post_write",
			projectRoot: project,
			toolName: "write",
			filePath: chapter,
			relPath: "第1章.md",
		});
		assert.equal(resChapter.executed, 1);
		assert.match(resChapter.messages[0] ?? "", /text_stats/);
		assert.match(resChapter.messages[0] ?? "", /正文/);

		const metaFile = path.join(project, ".yoop", "theme.md");
		fs.writeFileSync(metaFile, "# 主题\n", "utf8");
		const resMeta = runHooksForEvent({
			event: "post_write",
			projectRoot: project,
			toolName: "write",
			filePath: metaFile,
			relPath: ".yoop/theme.md",
		});
		assert.equal(resMeta.messages.length, 0);
	});
});

test("preset hook: post-write-punctuation-check catches unclosed quotes and duplicate punctuation only", () => {
	withTempEnv(({ project }) => {
		const rule = buildHookRuleFromPreset("post-write-punctuation-check");
		addHookRule("project", project, rule);

		const cleanFile = path.join(project, "clean.md");
		fs.writeFileSync(cleanFile, "他说：“今晚别走。”\n```\n，，这里在代码块里\n```\n", "utf8");
		const resClean = runHooksForEvent({
			event: "post_write",
			projectRoot: project,
			toolName: "write",
			filePath: cleanFile,
			relPath: "clean.md",
		});
		assert.equal(resClean.messages.length, 0);

		const badFile = path.join(project, "bad.md");
		fs.writeFileSync(badFile, "他说：“今晚别走。\n风很大，，吹得门响。\n", "utf8");
		const resBad = runHooksForEvent({
			event: "post_write",
			projectRoot: project,
			toolName: "write",
			filePath: badFile,
			relPath: "bad.md",
		});
		assert.equal(resBad.messages.length, 1);
		assert.match(resBad.messages[0], /未闭合/);
		assert.match(resBad.messages[0], /重复标点/);
	});
});

test("preset hook: turn-end-git-reminder stays silent below threshold and alerts user above threshold", () => {
	withTempEnv(({ project }) => {
		execFileSync("git", ["init"], { cwd: project, stdio: "ignore" });
		execFileSync("git", ["config", "user.email", "test@example.com"], { cwd: project, stdio: "ignore" });
		execFileSync("git", ["config", "user.name", "Test"], { cwd: project, stdio: "ignore" });
		fs.writeFileSync(path.join(project, "init.md"), "init\n", "utf8");
		execFileSync("git", ["add", "."], { cwd: project, stdio: "ignore" });
		execFileSync("git", ["commit", "-m", "init"], { cwd: project, stdio: "ignore" });

		const rule = buildHookRuleFromPreset("turn-end-git-reminder");
		addHookRule("project", project, rule);

		// Below threshold (1 file, 2 lines) -> silent
		fs.writeFileSync(path.join(project, "ch1.md"), "第一行\n第二行\n", "utf8");
		const quiet = runHooksForEvent({ event: "turn_end", projectRoot: project });
		assert.equal(quiet.messages.length, 0);

		// Above file threshold (3 untracked files) -> user reminder
		fs.writeFileSync(path.join(project, "ch2.md"), "a\n", "utf8");
		fs.writeFileSync(path.join(project, "ch3.md"), "b\n", "utf8");
		const loud = runHooksForEvent({ event: "turn_end", projectRoot: project });
		assert.equal(loud.messages.length, 1);
		assert.match(loud.messages[0], /Git 提醒/);
		assert.match(loud.messages[0], /3 个未提交文件/);
	});
});

test("preset hook: turn-end-notify and testRunSingleHook work cleanly", () => {
	withTempEnv(({ project }) => {
		const prevDry = process.env.YOOP_HOOK_NOTIFY_DRY_RUN;
		process.env.YOOP_HOOK_NOTIFY_DRY_RUN = "1";
		try {
			const rule = buildHookRuleFromPreset("turn-end-notify");
			const res = testRunSingleHook({ ...rule, command: `${rule.command} --test` }, project);
			assert.equal(res.ok, true);
			assert.equal(res.exitCode, 0);
			assert.match(res.stdout, /写作完成/);
		} finally {
			if (prevDry === undefined) delete process.env.YOOP_HOOK_NOTIFY_DRY_RUN;
			else process.env.YOOP_HOOK_NOTIFY_DRY_RUN = prevDry;
		}
	});
});
