# Changelog

## v0.1.0 (initial release)

The first agentloupe cut. Spec-first HTML+CSS layout CLI.

### Features

- 5 CLI commands: `render`, `watch`, `new`, `schema`, `validate`
- 7 layer types: `box`, `heading`, `paragraph`, `link`, `image`, `input`, `list`
- Full YAML/JSON spec parsing
- JSON Schema output (LLM contract)
- Structured `transform` (allowlist of 14 functions)
- `box_shadow` regex-pinned grammar
- `fragments` escape hatch with per-tag attribute allowlist
- URL scheme validation (rejects `javascript:`, `data:`, `vbscript:`)
- byte-stable rendering (same spec → same HTML)
- 1 preset (`card`)

### Deliberately NOT in v0.1 (deferred to v0.2)

- `view` / `views[]` (responsive)
- `fit --json` (measurement)
- `notes` / `.loupe/HINTS.md` (NL feedback loop)
- snapshot / PNG export
- headless DOM
- HTTP server + SSE live-reload
- `agentloupe serve`
- `--open` flag
- `class` / `data-*` / `aria-*` attrs on fragments
- `matrix`, `matrix3d` transform functions
- CSS Color 4 (`hsl`, `rgb(... / alpha)`)
- `hero`, `pricing`, `form` presets

### Planned breaking changes (v0.1 → v0.2)

- `box_shadow` may rename from a regex string to a structured form.
- `view` may be reintroduced as `views[]`.
- `notes` field may be added (different from v0.1 hint).
