# AGENTS.md

Repository guidelines for AI coding agents working on **OpenCode TOC**.

## Language Conventions

- **All repository files and documentation** (`README.md`, `AGENTS.md`, code comments, commit/change descriptions, PR descriptions, test names) MUST be written in **English**.
- **Interactive development conversations** with the user should be conducted in **Traditional Chinese** (unless the user asks otherwise).

## Architecture Overview

`opencode-toc` is a zero-build **OpenCode v2 Desktop GUI Plugin** exported via `package.json` `"./gui-experimental": "./gui/plugin.toml"` targeting **Contract `1.15`**.

- **No DOM / CSS injection**: OpenCode Desktop v2 runs GUI plugins in a native Rune/Psychoscript sandbox using `@opencode/plugin` and `@opencode/ui` (`require()` CommonJS modules). Do not reference browser globals (`window`, `document`, CSS stylesheets).
- **Zero privileged capabilities**: Keep `capabilities` omitted in `gui/plugin.toml`. Only use window-safe services (`Sessions`, `Timeline`, `Store`, `Theme`, `I18n`, `Dialog`, `Toast`).
- **Pure logic isolation**: Keep testable domain logic inside `gui/lib/*.js` with zero runtime dependency on `@opencode/plugin` or `@opencode/ui` so `bun test` can thoroughly verify behavior without launching Desktop.
- **Frozen styles & semantic tokens**: Define shared style objects with `Object.freeze(...)` in `gui/lib/styles.js` and use `SemanticToken` names exclusively (never hardcode theme hex colors).
- **Minimalist UI constraint**: Keep the main floating toolbar strictly limited to the 6 agreed Unicode icon buttons (`⤒`, `↑`, `↓`, `⤓`, `⌕`, `⚙`) plus the drag handle (`⋮⋮`). Avoid adding text labels to toolbar buttons; put explanations in localized `help` tooltips and `label` attributes.
- **Locale parity**: Any change to translation keys must be updated identically in `gui/locales/en.json`, `gui/locales/zht.json`, `gui/locales/zh.json`, and `gui/lib/catalogs.js` (enforced by `test/i18n.test.js`).

## Tooling & Workflow

- **Package manager & test runner**: `bun` (`bun install`, `bun test`, `bun run typecheck`, `bun run validate`, `bun run check`).
- **Version control**: Colocated `jj` + `git` (`jj status`, `jj diff`, `jj describe`, `jj new`).
- **Verification**: Always run `bun run check` after modifying any file under `gui/`, `scripts/`, or `test/`.
