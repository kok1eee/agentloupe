# agentloupe — LLM contract

This file is the contract between an LLM agent and the `agentloupe` tool.
If you are an LLM and want to use agentloupe, follow this contract.

## Tool name

`agentloupe`

## Tool purpose

Render a structured layout spec to HTML+CSS, iteratively. The agent provides
spec edits; the tool renders. The user reviews the HTML in a browser.

## Tool input (JSON Schema)

The schema is the `layers` array. Each layer is a typed object with the
following discriminator:

```yaml
type: <layer-type>   # one of: box, heading, paragraph, link, image, input, list
```

Layer types:

- `box` — universal container (renders as `<div>`). Has `children`.
- `heading` — `<h2>` with `text`, `size`, `weight`, `color`, `align`.
- `paragraph` — `<p>` with `text`, `size`, `color`, `align`. Optional `fragments`.
- `link` — `<a>` with `text`, `href`, `variant: inline|button`, `target`.
- `image` — `<img>` with `src`, `alt`, `width`, `height`, `object_fit`.
- `input` — `<input>` with `input_type: text|email|password`, `placeholder`, `name`.
- `list` — `<ul>` or `<ol>` with `items: [{ text: string }]`.

## Forbidden patterns (v0.1)

- `type: text` — use `box` instead.
- `type: card` — use `box` (the `card` name is a preset, not a type).
- `bg: ...` — use `background: ...`.
- `class: ...` — forbidden in v0.1. v0.2 will allow `data-loupe-class`.
- `view: { ... }` — removed in v0.1. v0.2 will add `views[]`.
- `notes: ...` — removed in v0.1. v0.2 will add `.loupe/HINTS.md`.
- `transform: <CSS string>` — use structured objects:
  ```yaml
  transform:
    - { translateX: 20, unit: "px" }
    - { rotate: 12, unit: "deg" }
  ```
- `box_shadow: <string without units>` — every length needs `px` unit.

## URL safety

`href` and `src` accept: `http:`, `https:`, `mailto:`, `tel:`, `/path`, `./path`, `../path`.
Rejected: `javascript:`, `data:`, `vbscript:`, anything else.

## XSS surface

`fragments` is the structured escape hatch. Each fragment has `tag` (allowlist)
and optional `text` + `attrs` (per-tag allowlist). URL-bearing attrs are
scheme-validated. Universal attrs (`class`, `style`, `id`, `data-*`, `aria-*`)
are forbidden in v0.1.

## Output

The tool emits self-contained HTML+CSS:

```html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>agentloupe</title>
  <style>...</style>
</head>
<body>
  <div class="L0">...</div>
  <div class="L1">...</div>
</body>
</html>
```

## Iteration loop

1. Agent emits spec.
2. `agentloupe render spec.yml -o index.html`
3. User opens `index.html` in browser.
4. User says "move this 20px right" (natural language).
5. Agent edits spec.
6. `agentloupe watch spec.yml` re-renders on save.
7. User refreshes browser.
8. Repeat.

## Failure handling

- `validate --json` returns `{ valid: false, errors: [...] }` → fix spec first.
- `render` exits 1 on spec error. Read stderr.
- `render` exits 2 on IO error. Check file permissions.

## See also

- `agentloupe schema --json` — full JSON Schema
- `agentloupe schema --md` — human-readable table
- `examples/card.loupe.yml` — canonical example
