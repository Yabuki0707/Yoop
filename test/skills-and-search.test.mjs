import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-skill-home-"));
const tmpShared = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-skill-shared-"));
const tmpProj = fs.mkdtempSync(path.join(os.tmpdir(), "yoop-skill-proj-"));
process.env.YOOP_HOME = tmpHome;
process.env.YOOP_SHARED_SKILLS_DIR = tmpShared;

const {
	ensureDefaultSkills,
	getAllowedSkillReadRoots,
	listSkills,
	parseSkillFrontmatter,
	formatSkillsPromptSection,
} = await import("../dist/core/skills.js");
const { composeSystemPrompt, ensureDefaultPromptFiles } = await import("../dist/core/prompts.js");
const { evaluateToolPermission } = await import("../dist/core/permissions.js");
const searchMod = await import("../data/skills/web-search/scripts/search.mjs");

test("parses SKILL.md YAML frontmatter including quoted and multiline descriptions", () => {
	const md = [
		"---",
		"name: demo-skill",
		"description: >",
		"  First line of description",
		"  second line.",
		"disable-model-invocation: true",
		"---",
		"# Body",
	].join("\n");
	const fm = parseSkillFrontmatter(md);
	assert.equal(fm.name, "demo-skill");
	assert.equal(fm.description, "First line of description second line.");
	assert.equal(fm.disableModelInvocation, true);
});

test("seeds built-in web-search skill into YOOP_HOME, scans shared read-only, and respects project > global > shared precedence", () => {
	// Put a shared skill and a conflicting skill in shared dir
	fs.mkdirSync(path.join(tmpShared, "shared-only"), { recursive: true });
	fs.writeFileSync(
		path.join(tmpShared, "shared-only", "SKILL.md"),
		"---\nname: shared-only\ndescription: From shared agents dir\n---\nShared body\n",
		"utf8",
	);
	fs.mkdirSync(path.join(tmpShared, "override-me"), { recursive: true });
	fs.writeFileSync(
		path.join(tmpShared, "override-me", "SKILL.md"),
		"---\nname: override-me\ndescription: Shared version\n---\n",
		"utf8",
	);

	// Put a project override
	fs.mkdirSync(path.join(tmpProj, ".yoop", "skills", "override-me"), { recursive: true });
	fs.writeFileSync(
		path.join(tmpProj, ".yoop", "skills", "override-me", "SKILL.md"),
		"---\nname: override-me\ndescription: Project version\n---\n",
		"utf8",
	);

	ensureDefaultSkills();

	// Never seeds into shared dir; only web-search ships as default skill now
	assert.equal(fs.existsSync(path.join(tmpShared, "web-search")), false);
	assert.equal(fs.existsSync(path.join(tmpShared, "yoop")), false);
	assert.equal(fs.existsSync(path.join(tmpHome, "skills", "web-search", "SKILL.md")), true);
	assert.equal(fs.existsSync(path.join(tmpHome, "skills", "web-search", "scripts", "search.mjs")), true);
	assert.equal(fs.existsSync(path.join(tmpHome, "skills", "web-search", "references", "query-options.md")), true);
	assert.equal(fs.existsSync(path.join(tmpHome, "skills", "yoop")), false);

	const skills = listSkills(tmpProj);
	const webSearch = skills.find((s) => s.name === "web-search");
	const yoopSkill = skills.find((s) => s.name === "yoop");
	const sharedOnly = skills.find((s) => s.name === "shared-only");
	const overridden = skills.find((s) => s.name === "override-me");

	assert.ok(webSearch);
	assert.equal(webSearch.source, "global");
	assert.equal(webSearch.readOnly, false);

	assert.equal(yoopSkill, undefined);

	assert.ok(sharedOnly);
	assert.equal(sharedOnly.source, "shared");
	assert.equal(sharedOnly.readOnly, true);

	assert.ok(overridden);
	assert.equal(overridden.source, "project");
	assert.equal(overridden.description, "Project version");
});

test("composes <available_skills> section and respects disabledSkills", () => {
	ensureDefaultPromptFiles();
	const skills = listSkills(tmpProj);
	const sectionAll = formatSkillsPromptSection(skills);
	assert.ok(sectionAll.includes("<available_skills>"));
	assert.ok(sectionAll.includes("<name>web-search</name>"));
	assert.ok(sectionAll.includes("<name>shared-only</name>"));

	const sectionDisabled = formatSkillsPromptSection(skills, ["web-search"]);
	assert.ok(!sectionDisabled.includes("<name>web-search</name>"));
	assert.ok(sectionDisabled.includes("<name>shared-only</name>"));

	const fullPrompt = composeSystemPrompt({
		mainPromptId: "concise-free",
		moduleIds: [],
		projectRoot: tmpProj,
		disabledSkills: ["shared-only"],
	});
	assert.ok(fullPrompt.includes("<name>web-search</name>"));
	assert.ok(!fullPrompt.includes("<name>yoop</name>"));
	assert.ok(!fullPrompt.includes("<name>shared-only</name>"));
});

test("evaluateToolPermission allows read-only access to skill roots while keeping write blocked outside project", () => {
	const extraReadRoots = getAllowedSkillReadRoots(tmpProj);
	const globalSkillFile = path.join(tmpHome, "skills", "web-search", "SKILL.md");
	const sharedSkillFile = path.join(tmpShared, "shared-only", "SKILL.md");
	const unrelatedHostFile = path.join(os.tmpdir(), "unrelated-secret.txt");

	// Read allowed in skill roots even in readonly tier
	assert.equal(
		evaluateToolPermission({
			toolName: "read",
			input: { path: globalSkillFile },
			tier: "readonly",
			projectRoot: tmpProj,
			extraReadRoots,
		}).action,
		"allow",
	);
	assert.equal(
		evaluateToolPermission({
			toolName: "read",
			input: { path: sharedSkillFile },
			tier: "readonly",
			projectRoot: tmpProj,
			extraReadRoots,
		}).action,
		"allow",
	);

	// Read still blocked outside project & skill roots
	assert.equal(
		evaluateToolPermission({
			toolName: "read",
			input: { path: unrelatedHostFile },
			tier: "auto",
			projectRoot: tmpProj,
			extraReadRoots,
		}).action,
		"block",
	);

	// Write STILL blocked inside external skill roots even in auto tier
	assert.equal(
		evaluateToolPermission({
			toolName: "write",
			input: { path: sharedSkillFile, content: "hack" },
			tier: "auto",
			projectRoot: tmpProj,
			extraReadRoots,
		}).action,
		"block",
	);
});

test("web-search SKILL.md documents DeepSeek docs URL, Tavily priority, DeepSeek limitations, and missing-key requirement", () => {
	const skillPath = path.resolve("data/skills/web-search/SKILL.md");
	const raw = fs.readFileSync(skillPath, "utf8");
	assert.ok(raw.includes("https://api-docs.deepseek.com/zh-cn/guides/search/"));
	assert.ok(raw.includes("TAVILY_API_KEY"));
	assert.ok(raw.includes("DEEPSEEK_API_KEY"));
	assert.ok(/逊于|不如|弱于/.test(raw));
	assert.ok(/要求.*提供|请用户提供|向用户/.test(raw));
});

test("web-search script prioritizes Tavily, falls back to DeepSeek Search API, and demands key when both missing", async () => {
	// 1. Missing both env vars -> error asking user to provide key + stating DeepSeek < Tavily
	const missing = await searchMod.runSearch({
		query: "唐代长安坊市制度",
		env: {},
	});
	assert.equal(missing.ok, false);
	assert.equal(missing.exitCode, 2);
	assert.ok(missing.message.includes("TAVILY_API_KEY"));
	assert.ok(missing.message.includes("DEEPSEEK_API_KEY"));
	assert.ok(/逊于|不如/.test(missing.message));

	// 2. Both keys present -> auto chooses Tavily first
	let calledUrl = "";
	let calledHeaders = {};
	let calledBody = {};
	const mockFetch = async (url, init) => {
		calledUrl = String(url);
		calledHeaders = init?.headers ?? {};
		calledBody = JSON.parse(String(init?.body ?? "{}"));
		if (calledUrl.includes("tavily.com")) {
			return {
				ok: true,
				status: 200,
				async json() {
					return {
						answer: "Tavily summary",
						results: [{ title: "T1", url: "https://example.com/1", content: "Body 1", score: 0.95 }],
					};
				},
			};
		}
		return {
			ok: true,
			status: 200,
			async json() {
				return {
					type: "text",
					results: [
						{
							rerank_score: 2.2,
							title: "DS1",
							url: "https://example.com/ds1",
							snippet: "Short snippet",
							summary: "Long summary from DeepSeek",
							content: "Full content",
							site_name: "Example",
							date: "2026-06-01T08:00:00+08:00",
							authority: 3,
						},
					],
				};
			},
		};
	};

	const resTavily = await searchMod.runSearch({
		query: "唐代长安坊市制度",
		count: 3,
		depth: "advanced",
		timeRange: "month",
		includeDomains: ["zh.wikipedia.org"],
		excludeDomains: ["spam.example"],
		chunksPerSource: 2,
		minScore: 0.5,
		env: { TAVILY_API_KEY: "tvly-test", DEEPSEEK_API_KEY: "ds-test" },
		fetchImpl: mockFetch,
	});
	assert.equal(resTavily.ok, true);
	assert.equal(resTavily.provider, "tavily");
	assert.equal(calledUrl, "https://api.tavily.com/search");
	assert.equal(calledBody.max_results, 3);
	assert.equal(calledBody.search_depth, "advanced");
	assert.equal(calledBody.time_range, "month");
	assert.deepEqual(calledBody.include_domains, ["zh.wikipedia.org"]);
	assert.deepEqual(calledBody.exclude_domains, ["spam.example"]);
	assert.equal(calledBody.chunks_per_source, 2);
	assert.ok(resTavily.formatted.includes("T1"));

	// 2b. Tavily Extract two-step pipeline
	const resExtract = await searchMod.runSearch({
		query: "宵禁时间",
		extractUrls: ["https://example.com/1"],
		chunksPerSource: 3,
		env: { TAVILY_API_KEY: "tvly-test" },
		fetchImpl: async (url, init) => {
			calledUrl = String(url);
			calledBody = JSON.parse(String(init?.body ?? "{}"));
			return {
				ok: true,
				status: 200,
				async json() {
					return { results: [{ url: "https://example.com/1", raw_content: "唐代长安实行坊市分离与宵禁。" }] };
				},
			};
		},
	});
	assert.equal(resExtract.ok, true);
	assert.equal(resExtract.provider, "tavily-extract");
	assert.equal(calledUrl, "https://api.tavily.com/extract");
	assert.deepEqual(calledBody.urls, ["https://example.com/1"]);
	assert.equal(calledBody.chunks_per_source, 3);
	assert.ok(resExtract.formatted.includes("坊市分离"));

	// 3. Only DEEPSEEK_API_KEY -> calls official DeepSeek Search endpoint and includes inferiority notice
	const resDeepSeek = await searchMod.runSearch({
		query: "唐代长安坊市制度 site:zh.wikipedia.org",
		count: 5,
		needContent: true,
		oriQuestion: "唐代长安怎么宵禁？",
		env: { DEEPSEEK_API_KEY: "ds-test" },
		fetchImpl: mockFetch,
	});
	assert.equal(resDeepSeek.ok, true);
	assert.equal(resDeepSeek.provider, "deepseek");
	assert.equal(calledUrl, "https://api.deepseek.com/v1/tools/search");
	assert.equal(calledHeaders.Authorization, "Bearer ds-test");
	assert.equal(calledBody.type, "text");
	assert.equal(calledBody.count, 5);
	assert.equal(calledBody.need_content, true);
	assert.equal(calledBody.ori_question, "唐代长安怎么宵禁？");
	assert.ok(resDeepSeek.formatted.includes("DS1"));
	assert.ok(resDeepSeek.formatted.includes("逊于"));

	// 4. Direct CLI invocation with empty env exits with code 2
	const cli = spawnSync(process.execPath, [path.resolve("data/skills/web-search/scripts/search.mjs"), "测试查询"], {
		env: { PATH: process.env.PATH ?? "" },
		encoding: "utf8",
	});
	assert.equal(cli.status, 2);
	assert.ok((cli.stderr + cli.stdout).includes("TAVILY_API_KEY"));
});

test("data/skills excludes yoop skill and package.json bundles data, docs, external-skill, dist, bin, AGENTS.md", () => {
	assert.equal(fs.existsSync(path.resolve("data/skills/yoop")), false);
	const pkg = JSON.parse(fs.readFileSync(path.resolve("package.json"), "utf8"));
	assert.ok(Array.isArray(pkg.files), "package.json should explicitly declare files[]");
	for (const entry of ["bin", "dist", "data", "docs", "external-skill", "AGENTS.md"]) {
		assert.ok(pkg.files.includes(entry), `package.json files[] must include ${entry}`);
	}
});

test.after(() => {
	fs.rmSync(tmpHome, { recursive: true, force: true });
	fs.rmSync(tmpShared, { recursive: true, force: true });
	fs.rmSync(tmpProj, { recursive: true, force: true });
});
