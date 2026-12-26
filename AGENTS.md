# AGENTS.md

This repository is **agent-developed** (TypeScript ESM, Node >= 22.19, zero runtime dependencies).
Pi (`@earendil-works/pi-coding-agent` + `@earendil-works/pi-tui`) is used strictly as a backend Agent/TUI engine; zero Pi branding may appear in Yoop UI.

## Verification Gate (Required Before Claiming Done)

```bash
npm run verify
```

Runs in order: `tsc --noEmit` -> `node ./scripts/check-arch.mjs` -> `tsc` -> `node --test ./test/*.test.mjs`.
No task is complete until `npm run verify` exits 0.

## Architecture & Layer Boundaries (Enforced by `scripts/check-arch.mjs`)

| Layer | Path | Allowed Imports | Responsibility |
| --- | --- | --- | --- |
| Core | `src/core/` | `node:*`, `src/core/` | Domain types, paths, `.yoop` projects, permissions, fingerprints, prompts, ban-words, i18n |
| Agent | `src/agent/` | `node:*`, `src/core/`, `src/agent/` | Pi SDK bridge, shared `tool-guard`, session lifecycle, subagent runner |
| UI | `src/ui/` | `node:*`, `src/core/`, `src/agent/`, `src/ui/` | TUI layout, overlays, tool cards, status bar, menus, thin `app.ts` orchestrator |
| Data | `data/` | JSON & default skills | Hot-reload seed presets (`main/`, `modules/`), default initial skill (`skills/web-search/`), `providers.json`, and 17 locales (`i18n/`) |
| Docs | `docs/` | Markdown | External-agent/user docs index (`README.md`, `usage.md`, `customization.md`, `architecture.md`) |
| External Skill | `external-skill/` | Claude Skill | Standalone `external-skill/yoop/` (`SKILL.md` + `references/overview.md`) for other agents; NEVER place in `data/skills/`; surfaced via `/agent-prompt` |

Hard limits checked automatically:
- Max 380 lines per `src/**/*.ts` file; split by responsibility before adding features.
- Zero explicit `any`, `@ts-ignore`, `@ts-expect-error`, or `@ts-nocheck`.
- Zero leftover `.mjs` files in `src/`.
- Primary locales (`zh-CN`, `zh-TW`, `en`) must have 100% key parity; all 17 locales in `data/i18n/*.json` must be valid JSON with required core keys and zero unknown/empty entries.

## Irreducible Product Invariants

1. **Never auto-bind `cwd`**: always show project picker on startup unless `--project <dir>` is passed.
2. **Never modify `~/.pi/agent/`**: read-only fallback only; Yoop writes exclusively to `~/.yoop/` and `<project>/.yoop/`.
3. **Single tool-guard pipeline**: both main session and subagents must route `tool_call` / `tool_result` through `src/agent/tool-guard.ts` (permission tier + project boundary + `FileFingerprintStore` + `hard-ban-words` reject/warn).
4. **Permission rules**: default tier is `ask`; `readonly` blocks writes and `bash`; `ask` prompts before `write`/`edit`/`bash`; `auto` allows project writes and `bash`.
5. **Unified ban-words hub**: `ban-words-preset` modules (`editable: false`) merge into `hard-ban-words` with deduplication and must never inject separately into the system prompt.
6. **Command split**: `/model` and `/thinking` remain two distinct commands.

## Engineering Discipline

- **TDD**: add or update a failing test in `test/` before implementing behavior changes or bug fixes.
- **Promote mistakes up the pyramid**: when a bug recurs, add a type constraint, a check in `scripts/check-arch.mjs`, or a test — do not expand prose in this file.
- **No excuse comments**: prefer clear types and small functions over defensive commentary.
