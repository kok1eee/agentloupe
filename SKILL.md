# agentloupe — Skill

LLM-facing documentation. Read this when integrating agentloupe as a tool.

## Tool definition

```yaml
name: agentloupe
version: 0.1.0
description: |
  Layout agent's eye. Render a structured spec to HTML+CSS.
  Use this when the user wants to iterate on a web layout with
  natural-language corrections.
```

## Tool schema (use with `agentloupe schema --json`)

The canonical tool schema is the JSON Schema draft 2020-12. Mirror it in your tool definition:

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "layers": {
      "type": "array",
      "items": { "$ref": "#/$defs/layer" }
    }
  },
  "required": ["layers"]
}
```

See `agentloupe schema --json` for the full $defs.

## When to use

- User wants to **iterate** on a web layout (not just generate one).
- User says things like "this button is too small", "move this to the left", "make the heading bigger".
- You (the agent) want a **byte-stable** rendering for diffs.
- You want a **tight loop** with the user: edit spec → render → refresh.

## Do NOT use when

- User wants a PNG export. Use **pailow**.
- User wants server-side rendering. Use Next.js / Astro / etc.
- User wants a complex web app with state. Use React/Vue/Svelte.

## Workflow

1. **Read the spec** (use `agentloupe validate <spec> --json` to confirm it's valid).
2. **Render** (use `agentloupe render <spec> -o index.html`).
3. **Iterate**: edit the spec, re-render, show user.
4. **Maintain byte-identical**: same spec → same HTML. Use this for diffs.

## Failure modes

- `validate --json` returns `valid: false` → fix the spec before rendering.
- `render` returns nothing → the spec has validation errors. Check stderr.
- `watch` exits unexpectedly → check if the spec file was deleted.

## Example session

```yaml
# User: "build a card with a heading, a paragraph, and a button"
# Agent: emit
layers:
  - type: box
    grid: { cols: 12, col: 1, span: 4 }
    pad: 24
    radius: 12
    background: "#ffffff"
  - type: box
    grid: { cols: 12, col: 5, span: 8 }
    children:
      - type: heading
        text: "Welcome"
      - type: paragraph
        text: "Start here."
      - type: link
        text: "Get started"
        href: "/start"
        variant: button
```

```bash
agentloupe render spec.yml -o index.html
agentloupe watch spec.yml
```

## See also

- `agentloupe schema --md` — human-readable field reference
- `README.md` — installation and quick start
- `examples/card.loupe.yml` — canonical example
