import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const TMP_HOME = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-test-mat-"));
const TMP_PROJ = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-proj-mat-"));
process.env.YOOP_HOME = TMP_HOME;

const { analyzeTextStats, buildParagraphFrequencyBins, countFanqieWords, formatTextStatsReport } = await import(
	"../dist/core/text-stats.js"
);
const { buildLineDiffPreview, previewMutationDiff } = await import("../dist/core/diff.js");
const { CheckpointStore } = await import("../dist/core/checkpoints.js");
const { getProjectHooksFile, runHooksForEvent } = await import("../dist/core/hooks.js");
const { trustProjectHooks } = await import("../dist/core/project-trust.js");
const { FileFingerprintStore } = await import("../dist/core/fingerprint.js");
const { createTextStatsToolDefinition } = await import("../dist/agent/text-stats-tool.js");
const { evaluateToolCallGuard, evaluateToolResultGuard } = await import("../dist/agent/tool-guard.js");
const { matchModelBySpec, parsePermissionTierArg, parseThinkingLevelArg } = await import("../dist/agent/headless.js");
const { extractAtMentionPrefix, getAtFileSuggestions } = await import("../dist/ui/autocomplete.js");
const { createNavKeyDeduper } = await import("../dist/ui/key-dedup.js");
const { OptionList } = await import("../dist/ui/option-list.js");
const { createSelectListTheme } = await import("../dist/ui/theme.js");
const { SLASH_COMMANDS } = await import("../dist/ui/commands.js");

test("Fanqie word count counts Han chars, English words, number groups, punct, and excludes spaces", () => {
	const text = "   你好世界，hello world 2026！\n\n“他走了。”  ";
	const stats = countFanqieWords(text);
	// 你好世界(4) + hello(1) + world(1) + 2026(1) + 他走了(3) = 10 pure words
	assert.equal(stats.hanChars, 7);
	assert.equal(stats.englishWords, 2);
	assert.equal(stats.numberGroups, 1);
	assert.equal(stats.pureContentWords, 10);
	// 标点：， ！ “ 。 ” = 5
	assert.equal(stats.punctChars, 5);
	assert.equal(stats.fanqieTotal, 15);
	assert.equal(stats.dialogueWords, 4); // 他走了。
	assert.ok(stats.dialoguePercent > 20);
});

test("paragraph stats computes min, max, mean, variance, and bounded frequency bins (<=10 bins, step>=5)", () => {
	const sample = [
		"# 第一章 试探",
		"短句。",
		"这一段稍微长一点，有十几个字左右。",
		"这一段非常长，写了很多动作、细节、环境描写和人物之间的拉扯，用来测试区间跨度较大时的统计表是否依然不超过十个区间且每个区间至少五个字。",
		"“走吧。”他说。",
		"雨停了，街面上积着一层发灰的水。",
	].join("\n\n");

	const report = analyzeTextStats(sample);
	assert.equal(report.paragraphs.count, 5);
	assert.equal(report.paragraphs.min.paragraphIndex, 1);
	assert.equal(report.paragraphs.min.length, 3);
	assert.equal(report.paragraphs.max.paragraphIndex, 3);
	assert.ok(report.paragraphs.mean > 10);
	assert.ok(report.paragraphs.variance > 0);
	assert.ok(report.paragraphs.binStep >= 5);
	assert.ok(report.paragraphs.bins.length >= 1 && report.paragraphs.bins.length <= 10);
	const totalCount = report.paragraphs.bins.reduce((acc, b) => acc + b.count, 0);
	assert.equal(totalCount, 5);

	// Extreme spread check: 1 to 1000 words still stays <= 10 bins and step >= 5
	const extreme = buildParagraphFrequencyBins([2, 18, 45, 120, 480, 999]);
	assert.ok(extreme.step >= 5);
	assert.ok(extreme.bins.length <= 10);
	assert.equal(extreme.bins.reduce((a, b) => a + b.count, 0), 6);

	// large paragraph counts must not blow the argument stack
	const huge = Array.from({ length: 130_000 }, (_, i) => (i % 1000) + 1);
	const hugeBins = buildParagraphFrequencyBins(huge);
	assert.equal(hugeBins.bins.reduce((a, b) => a + b.count, 0), 130_000);
	assert.ok(hugeBins.bins.length <= 10);

	const formatted = formatTextStatsReport(report, "ch01.md");
	assert.match(formatted, /番茄口径总字数/);
	assert.match(formatted, /方差/);
	assert.match(formatted, /段长区间/);
});

test("text_stats tool handles file, directory, direct text, and blocks outside path", async () => {
	const chDir = path.join(TMP_PROJ, "chapters");
	fs.mkdirSync(chDir, { recursive: true });
	const ch1 = path.join(chDir, "ch01.md");
	fs.writeFileSync(ch1, "# 第一章\n\n灯灭了。\n\n他推开门走了出去。\n", "utf8");

	const tool = await createTextStatsToolDefinition(TMP_PROJ);
	const r1 = await tool.execute("c1", { path: "chapters/ch01.md" });
	assert.equal(r1.isError, undefined);
	assert.match(r1.content[0].text, /chapters\/ch01\.md/);

	const r2 = await tool.execute("c2", { path: "chapters" });
	assert.equal(r2.isError, undefined);
	assert.match(r2.content[0].text, /共 1 个文件/);

	const r3 = await tool.execute("c3", { text: "第一段测试。\n\n第二段更长一点的测试内容。" });
	assert.equal(r3.isError, undefined);
	assert.match(r3.content[0].text, /共 2 段/);

	const r4 = await tool.execute("c4", { path: path.join(os.tmpdir(), "outside.md") });
	assert.equal(r4.isError, true);
});

test("line diff preview and CheckpointStore undo restore disk state cleanly", async () => {
	const target = path.join(TMP_PROJ, "draft.md");
	fs.writeFileSync(target, "第一行\n旧的第二行\n第三行\n", "utf8");

	const diff = previewMutationDiff("edit", target, {
		edits: [{ oldText: "旧的第二行", newText: "新的第二行\n新增行" }],
	});
	assert.ok(diff);
	assert.equal(diff.removed, 1);
	assert.equal(diff.added, 2);
	assert.ok(diff.lines.some((l) => l.kind === "del" && l.text.includes("旧的第二行")));
	assert.ok(diff.lines.some((l) => l.kind === "add" && l.text.includes("新的第二行")));

	const newDiff = buildLineDiffPreview(null, "甲\n乙\n丙");
	assert.equal(newDiff.added, 3);
	assert.equal(newDiff.removed, 0);

	const cpStore = new CheckpointStore(TMP_PROJ);
	const fpStore = new FileFingerprintStore();
	fpStore.recordFromDisk(target);

	let seenDiff = null;
	const blocked = await evaluateToolCallGuard(
		{
			toolName: "edit",
			input: { path: "draft.md", edits: [{ oldText: "旧的第二行", newText: "改后第二行" }] },
		},
		{
			projectRoot: TMP_PROJ,
			buildSystemPrompt: () => "",
			getPermissionState: () => ({ tier: "ask" }),
			getPromptState: () => ({
				mainPromptId: "concise-free",
				moduleIds: [],
				moduleOptions: {},
				defaultCotLanguage: "zh-CN",
				themeText: "",
			}),
			fingerprintStore: fpStore,
			checkpointStore: cpStore,
			onConfirmWrite: async (req) => {
				seenDiff = req.diffPreview;
				return true;
			},
		},
	);
	assert.equal(blocked, undefined);
	assert.ok(seenDiff && seenDiff.added === 1 && seenDiff.removed === 1);
	assert.equal(cpStore.size(), 1);

	// Simulate actual write + new file creation + undo
	fs.writeFileSync(target, "第一行\n改后第二行\n第三行\n", "utf8");
	cpStore.markAfterMutation(target);
	const brandNew = path.join(TMP_PROJ, "brand-new.md");
	cpStore.capture(brandNew, "write", "write brand-new.md");
	fs.writeFileSync(brandNew, "新建内容", "utf8");
	cpStore.markAfterMutation(brandNew);

	const undo1 = cpStore.undoLatest();
	assert.equal(undo1.ok, true);
	assert.equal(fs.existsSync(brandNew), false);

	const undo2 = cpStore.undoLatest();
	assert.equal(undo2.ok, true);
	assert.equal(fs.readFileSync(target, "utf8"), "第一行\n旧的第二行\n第三行\n");
});

test("hooks run pre_tool_use blocking, post_write feedback, and skip in readonly tier", async () => {
	const hookProj = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-hook-proj-"));
	const hooksFile = getProjectHooksFile(hookProj);
	fs.mkdirSync(path.dirname(hooksFile), { recursive: true });
	fs.writeFileSync(
		hooksFile,
		JSON.stringify(
			{
				hooks: [
					{
						event: "pre_tool_use",
						matcher: "blocked.md",
						command: `node -e "console.error('禁止改动锁定文件'); process.exit(2)"`,
					},
					{
						event: "post_write",
						matcher: "*.md",
						command: `node -e "console.log('已同步:' + process.env.YOOP_REL_PATH)"`,
					},
				],
			},
			null,
			2,
		),
		"utf8",
	);
	trustProjectHooks(hookProj);

	// readonly skips hooks
	const roRes = runHooksForEvent(
		{ event: "pre_tool_use", projectRoot: hookProj, toolName: "write", relPath: "blocked.md" },
		{ permissionTier: "readonly" },
	);
	assert.equal(roRes.blocked, false);
	assert.equal(roRes.executed, 0);

	// auto executes pre_tool_use block
	const blockedRes = runHooksForEvent(
		{ event: "pre_tool_use", projectRoot: hookProj, toolName: "write", relPath: "blocked.md" },
		{ permissionTier: "auto" },
	);
	assert.equal(blockedRes.blocked, true);
	assert.match(blockedRes.blockReason, /禁止改动锁定文件/);

	// post_write hook appends output in tool result guard
	const okFile = path.join(hookProj, "ch02.md");
	fs.writeFileSync(okFile, "正文", "utf8");
	const fpStore = new FileFingerprintStore();
	const resGuard = await evaluateToolResultGuard(
		{ toolName: "write", input: { path: "ch02.md", content: "正文" }, content: [{ type: "text", text: "ok" }] },
		{
			projectRoot: hookProj,
			buildSystemPrompt: () => "",
			getPermissionState: () => ({ tier: "auto" }),
			getPromptState: () => ({
				mainPromptId: "concise-free",
				moduleIds: [],
				moduleOptions: {},
				defaultCotLanguage: "zh-CN",
				themeText: "",
			}),
			fingerprintStore: fpStore,
			onConfirmWrite: async () => true,
		},
	);
	assert.ok(resGuard);
	const appended = resGuard.content.map((p) => p.text ?? "").join("\n");
	assert.match(appended, /已同步:ch02\.md/);
});

test("@file autocomplete scans project files without fd and handles spaces & Chinese names", () => {
	fs.mkdirSync(path.join(TMP_PROJ, "设定"), { recursive: true });
	fs.writeFileSync(path.join(TMP_PROJ, "设定", "女主 档案.md"), "档案", "utf8");
	fs.mkdirSync(path.join(TMP_PROJ, ".git"), { recursive: true });
	fs.writeFileSync(path.join(TMP_PROJ, ".git", "HEAD"), "ref", "utf8");

	assert.deepEqual(extractAtMentionPrefix("参考 @女主"), { prefix: "@女主", query: "女主", quoted: false });
	assert.deepEqual(extractAtMentionPrefix('查看 @"设定/女主'), {
		prefix: '@"设定/女主',
		query: "设定/女主",
		quoted: true,
	});
	assert.equal(extractAtMentionPrefix("user@example.com"), null);

	const suggestions = getAtFileSuggestions(TMP_PROJ, "女主", false);
	assert.ok(suggestions.some((s) => s.value === '@"设定/女主 档案.md"'));
	const all = getAtFileSuggestions(TMP_PROJ, "", false);
	assert.equal(all.some((s) => s.description.includes(".git")), false);
});

test("nav key deduper drops ConPTY dual-emission duplicates (<24ms) while preserving repeats and reversals", () => {
	let clock = 1000;
	const dedup = createNavKeyDeduper({
		windowMs: 24,
		nowFn: () => clock,
		isKeyRepeat: (d) => d.includes(":2"),
	});

	assert.equal(dedup("\x1b[B"), false);
	clock += 3; // ConPTY duplicate 3ms later
	assert.equal(dedup("\x1b[B"), true);
	clock += 2; // immediate direction reversal is NOT dropped
	assert.equal(dedup("\x1b[A"), false);
	clock += 4; // Kitty explicit repeat (:2) is NOT dropped
	assert.equal(dedup("\x1b[1;1:2A"), false);
	clock += 40; // normal second tap after 40ms is NOT dropped
	assert.equal(dedup("\x1b[A"), false);

	// OptionList integration check
	let listClock = 2000;
	const list = new OptionList(
		[
			{ value: "1", label: "一" },
			{ value: "2", label: "二" },
			{ value: "3", label: "三" },
		],
		5,
		createSelectListTheme(),
		{ dedupWindowMs: 24, nowFn: () => listClock },
		"noMatch",
	);
	list.handleInput("\x1b[B");
	listClock += 5;
	list.handleInput("\x1b[B"); // duplicate dropped
	assert.equal(list.getSelectedItem()?.value, "2");
	listClock += 35;
	list.handleInput("\x1b[B"); // next press accepted
	assert.equal(list.getSelectedItem()?.value, "3");
});

test("headless CLI helpers and /undo command registration work cleanly", () => {
	assert.ok(SLASH_COMMANDS.includes("undo"));
	assert.equal(parsePermissionTierArg("AUTO"), "auto");
	assert.equal(parsePermissionTierArg(null), null);
	assert.throws(() => parsePermissionTierArg("invalid"), /readonly \| ask \| auto/);
	assert.throws(() => parsePermissionTierArg(""), /无效/);
	assert.equal(parseThinkingLevelArg("xhigh"), "xhigh");
	assert.equal(parseThinkingLevelArg(undefined), null);
	assert.throws(() => parseThinkingLevelArg("bad"), /off \| minimal \| low \| medium \| high \| xhigh/);
	const models = [
		{ provider: "deepseek", id: "deepseek-chat" },
		{ provider: "openai", id: "gpt-5" },
	];
	assert.equal(matchModelBySpec(models, "deepseek/deepseek-chat")?.id, "deepseek-chat");
	assert.equal(matchModelBySpec(models, "gpt-5")?.provider, "openai");
});

test("craft-base includes casual chat rules and novel-structure-audit skill uses progressive disclosure", async () => {
	const { readCraftBasePrompt } = await import("../dist/core/prompts.js");
	const { ensureDefaultSkills, listSkills } = await import("../dist/core/skills.js");
	const base = readCraftBasePrompt();
	assert.match(base, /闲聊跟用户节奏：不强行拉回工作、不说教、不升华、不写议论文结尾/);
	assert.match(base, /闲聊时一次一个切入点，不长篇独白，不连环追问/);

	ensureDefaultSkills();
	const skills = listSkills();
	const audit = skills.find((s) => s.name === "novel-structure-audit");
	assert.ok(audit, "novel-structure-audit skill should be seeded");
	assert.match(audit.description, /AGENTS\.md/);
	assert.match(audit.description, /无意愿纠缠/);
	const skillBody = fs.readFileSync(audit.filePath, "utf8");
	assert.ok(skillBody.split(/\r?\n/).length <= 45, "SKILL.md should stay lean as a routing layer");
	assert.equal(fs.existsSync(path.join(audit.baseDir, "references", "audit-checklist.md")), true);
	assert.equal(fs.existsSync(path.join(audit.baseDir, "references", "incremental-guide.md")), true);
});
