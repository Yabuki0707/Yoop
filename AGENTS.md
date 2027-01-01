# AGENTS.md

This repository is **agent-developed** (TypeScript ESM, Node >= 22.19, zero runtime dependencies).
Pi (`@earendil-works/pi-coding-agent` + `@earendil-works/pi-tui`) is used strictly as a backend Agent/TUI engine; zero Pi branding may appear in Yoop UI.
The supported Pi range and pinned install version are declared in `package.json` → `piEngine` (`>=1.5.0 <1.6.0`, install `1.5.0`). Runtime refuses unsupported versions; install scripts pin/verify the version; CI installs the exact pinned version.

## Verification Gate (Required Before Claiming Done)

```bash
npm run verify
```

Runs in order: `node ./scripts/check-arch.mjs` -> `node ./scripts/check-release.mjs` -> `tsc` (with `noEmitOnError`) -> `node --test ./test/*.test.mjs`.
`npm test` builds first via `pretest`. No task is complete until `npm run verify` exits 0.

## Architecture & Layer Boundaries (Enforced by `scripts/check-arch.mjs`)

| Layer | Path | Allowed Imports | Responsibility |
| --- | --- | --- | --- |
| Entry (composition root) | `src/*.ts` (`cli.ts`, `cli-args.ts`) | `node:*`, all `src/` | CLI argument parsing and process wiring; never imported by core/agent/ui |
| Core | `src/core/` | `node:*`, `src/core/` | Domain types, paths, `.yoop` projects, permissions, fingerprints, prompts, ban-words, i18n |
| Agent | `src/agent/` | `node:*`, `src/core/`, `src/agent/` | Pi SDK bridge, shared `tool-guard`, session lifecycle, subagent runner |
| UI | `src/ui/` | `node:*`, `src/core/`, `src/agent/`, `src/ui/` | TUI layout, overlays, tool cards, status bar, menus, thin `app.ts` orchestrator |
| Data | `data/` | JSON & default skills | Hot-reload seed presets (`main/`, `modules/`), 5 default initial skills (`data/skills/`), `providers.json`, and 17 locales (`i18n/`) |
| Docs | `docs/` | Markdown | External-agent/user docs index (`README.md`, `usage.md`, `customization.md`, `architecture.md`) |
| External Skill | `external-skill/` | Claude Skill | Standalone `external-skill/yoop/SKILL.md` for other agents; NEVER place in `data/skills/`; surfaced via `/agent-prompt` |

Hard limits checked automatically (`scripts/check-arch.mjs` + `scripts/arch-rules.mjs`):
- Max 380 lines per `src/**/*.ts` file; split by responsibility before adding features.
- Zero explicit `any` in any type position (including `type X = any` and generic defaults), `@ts-ignore`, `@ts-expect-error`, or `@ts-nocheck`.
- Zero leftover `.mjs` files in `src/`.
- Imports are parsed from tokens (static, side-effect, `export * from`, `import()`, `require()`): only `node:*` and relative imports; layer/entry rules enforced; zero import cycles. Non-literal dynamic imports are allowed only in `src/agent/pi-bridge.ts`.
- Zero `console.*` outside `src/cli.ts`; zero `TODO` / `FIXME` / `XXX` / `HACK` markers in `src/`; zero empty `catch` blocks (a comment-only catch is allowed).
- All 17 locales in `data/i18n/*.json` must have 100% key parity with `zh-CN`, matching `{placeholder}` sets, zero unknown/empty entries, and no CJK leaks in non-CJK locales; `src/core/i18n-keys.ts` must mirror `zh-CN`; UI source (`src/ui/**`) must not hardcode CJK copy.
- `data/providers.json` must cover all 18 provider groups with valid `api`/`mode`/`label`; `data/skills/*/SKILL.md` must have valid YAML frontmatter (`name`, `description`); `external-skill/*/SKILL.md` must match its directory name and stay <= 500 lines.
- Release consistency (`scripts/check-release.mjs`): `package.json` version equals install scripts, package-lock, CHANGELOG, and all 17 READMEs; `package.json files[]` exists on disk; `piEngine` matches install scripts and CI; install scripts verify SHA-256 from `SHA256SUMS`.

## Irreducible Product Invariants

1. **Never auto-bind `cwd`**: always show project picker on startup unless `--project <dir>` is passed.
2. **Never modify `~/.pi/agent/`**: read-only fallback only; Yoop writes exclusively to `~/.yoop/` and `<project>/.yoop/` (Pi import is read-only and user-triggered).
3. **Single tool-guard pipeline**: both main session and subagents must route `tool_call` / `tool_result` through `src/agent/tool-guard.ts` (permission tier + project boundary + `FileFingerprintStore` + `hard-ban-words` reject/warn).
4. **Permission rules**: default tier is `ask`; `readonly` blocks writes and `bash`; `ask` prompts before `write`/`edit`/`bash`; `auto` allows project writes and `bash`. Permissions come only from `~/.yoop/settings.json` and CLI flags — project `config.json` cannot grant permissions.
5. **Unified ban-words hub**: `ban-words-preset` modules (`editable: false`) merge into `hard-ban-words` with deduplication and must never inject separately into the system prompt.
6. **Command split**: `/model` and `/thinking` remain two distinct commands.
7. **No `Ctrl+C` binding**: `Ctrl+C` is never bound to any action; exit only via `Ctrl+Q`, empty-input `Ctrl+D`, or `/quit`.

## Engineering Discipline

- **TDD**: add or update a failing test in `test/` before implementing behavior changes or bug fixes.
- **Promote mistakes up the pyramid**: when a bug recurs, add a type constraint, a check in `scripts/check-arch.mjs`, or a test — do not expand prose in this file.
- **No excuse comments**: prefer clear types and small functions over defensive commentary.
