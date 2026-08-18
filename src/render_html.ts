/**
 * render_html — design v0.4 §4.4 (Purity contract).
 *
 * 2 pure functions:
 *   - render(spec)         → no meta, no source comment
 *   - renderWithMeta(spec, meta) → with version + source path in HTML comment
 *
 * Both functions are byte-identical for the same input. This is enforced
 * by tests/test_render_byte_identical.ts (custom ESLint rule for purity
 * is deferred to v0.2 per design v0.4 §5.5).
 */

import type { Spec, Layer, BoxLayer, HeadingLayer, ParagraphLayer, LinkLayer, ImageLayer, InputLayer, ListLayer, RenderMeta, RenderOutput } from './types.js';
import { VERSION } from './version.js';
import { serializeTransforms } from './transform.js';

const DEFAULT_VERSION = VERSION;

/**
 * Pure function: render a Spec to HTML+CSS.
 *
 * No side effects. No `Date.now()`, no `Math.random()`, no `crypto.randomUUID()`,
 * no file I/O, no network calls. Same input → same output, byte-identical.
 */
export function render(spec: Spec): RenderOutput {
  const css = renderCss(spec);
  const body = renderBody(spec);
  const html = wrapHtml(body, css, null);
  return { html, css };
}

/**
 * Pure function: render with metadata injected as an HTML comment.
 *
 * `meta.sourcePath` is included in the comment when present. This is
 * intentionally NOT in `render(spec)` so the canonical contract is
 * deterministic without meta.
 */
export function renderWithMeta(spec: Spec, meta: RenderMeta): RenderOutput {
  const css = renderCss(spec);
  const body = renderBody(spec);
  const html = wrapHtml(body, css, meta);
  return { html, css };
}

// ─────────────────────────────────────────────────────────────────────────────
// CSS rendering
// ─────────────────────────────────────────────────────────────────────────────

function renderCss(spec: Spec): string {
  const rules: string[] = [];
  rules.push('* { box-sizing: border-box; }');
  rules.push('html, body { margin: 0; padding: 0; }');
  rules.push('body { font-family: ' + defaultFontFamily() + '; color: ' + defaultColor() + '; }');
  rules.push(renderRootGrid(spec));
  for (let i = 0; i < spec.layers.length; i++) {
    const layer = spec.layers[i];
    if (layer) rules.push(renderLayerCss(layer, `L${i}`));
  }
  return rules.join('\n') + '\n';
}

/**
 * Compute the grid container settings for the top-level layers.
 *
 * For v0.1 simplicity, all top-level layers share a single grid container
 * (`.ag-root`) sized by the first layer's `cols` (default 12). Rows gap is
 * the maximum `gap` declared across the layers (default 0).
 */
function renderRootGrid(spec: Spec): string {
  let cols = 12;
  let rowGap = 0;
  for (const layer of spec.layers) {
    if (layer.grid) {
      if (typeof layer.grid.cols === 'number' && layer.grid.cols > 0) cols = layer.grid.cols;
      if (typeof layer.grid.gap === 'number' && layer.grid.gap > rowGap) rowGap = layer.grid.gap;
    }
  }
  return `.ag-root { display: grid; grid-template-columns: repeat(${cols}, 1fr); row-gap: ${rowGap}px; }`;
}

function renderLayerCss(layer: Layer, prefix: string): string {
  const css: string[] = [];
  css.push(gridDecl(layer, prefix));
  css.push(boxDecls(layer, prefix));
  if ('transform' in layer && layer.transform && layer.transform.length > 0) {
    css.push(`  transform: ${escapeCssValue(serializeTransforms(layer.transform))};`);
  }
  return `.${prefix} { ${css.filter((s) => s.trim().length > 0).join('\n  ')} }`;
}

function gridDecl(layer: Layer, prefix: string): string {
  if (!layer.grid) return '';
  const col = layer.grid.col;
  const span = layer.grid.span;
  return `grid-column: ${col} / span ${span};`;
}

function boxDecls(layer: Layer, prefix: string): string {
  const decls: string[] = [];
  if (layer.type === 'box') {
    if (layer.background) decls.push(`background: ${escapeCssValue(layer.background)};`);
    if (typeof layer.radius === 'number') decls.push(`border-radius: ${layer.radius}px;`);
    if (layer.box_shadow) decls.push(`box-shadow: ${escapeCssValue(layer.box_shadow)};`);
    if (typeof layer.pad === 'number') decls.push(`padding: ${layer.pad}px;`);
    if (typeof layer.gap === 'number') decls.push(`gap: ${layer.gap}px;`);
    if (typeof layer.id === 'string') decls.push(`/* id: ${escapeCssValue(layer.id)} */`);
  }
  if (layer.type === 'heading' || layer.type === 'paragraph') {
    if (typeof layer.size === 'number') decls.push(`font-size: ${layer.size}px;`);
    if ('weight' in layer && typeof layer.weight === 'number') decls.push(`font-weight: ${layer.weight};`);
    if (layer.color) decls.push(`color: ${escapeCssValue(layer.color)};`);
    if (layer.align) decls.push(`text-align: ${layer.align};`);
  }
  if (layer.type === 'link') {
    if (layer.variant === 'button') {
      decls.push('display: inline-block;');
      decls.push('padding: 8px 16px;');
      decls.push('background: rgba(0, 0, 0, 0.05);');
      decls.push('border-radius: 4px;');
      decls.push('text-decoration: none;');
    }
  }
  return decls.join(' ');
}

// ─────────────────────────────────────────────────────────────────────────────
// HTML body rendering
// ─────────────────────────────────────────────────────────────────────────────

function renderBody(spec: Spec): string {
  const parts: string[] = [];
  for (let i = 0; i < spec.layers.length; i++) {
    const layer = spec.layers[i];
    if (layer) parts.push(renderLayer(layer, `L${i}`));
  }
  // Wrap top-level layers in a shared grid container so `grid-column` /
  // `grid-template-columns` actually apply (CSS Grid requires a grid container).
  return `<div class="ag-root">\n${parts.join('\n')}\n</div>`;
}

function renderLayer(layer: Layer, prefix: string): string {
  switch (layer.type) {
    case 'box':
      return renderBox(layer, prefix);
    case 'heading':
      return renderHeading(layer, prefix);
    case 'paragraph':
      return renderParagraph(layer, prefix);
    case 'link':
      return renderLink(layer, prefix);
    case 'image':
      return renderImage(layer, prefix);
    case 'input':
      return renderInput(layer, prefix);
    case 'list':
      return renderList(layer, prefix);
  }
}

function renderBox(layer: BoxLayer, prefix: string): string {
  const idAttr = layer.id ? ` id="${escapeHtml(layer.id)}"` : '';
  const children = (layer.children ?? []).map((c, i) =>
    renderLayer(c, `${prefix}_c${i}`),
  );
  const childCss = (layer.children ?? []).map((c, i) => renderLayerCss(c, `${prefix}_c${i}`));
  // Inline the child CSS via a style block to keep render() pure.
  const inner = children.join('\n');
  const style = childCss.length > 0 ? `<style>${childCss.join('\n')}</style>` : '';
  return `<div class="${prefix}"${idAttr}>\n${inner}\n${style}</div>`;
}

function renderHeading(layer: HeadingLayer, prefix: string): string {
  const idAttr = layer.id ? ` id="${escapeHtml(layer.id)}"` : '';
  return `<h2 class="${prefix}"${idAttr}>${escapeHtml(layer.text)}</h2>`;
}

function renderParagraph(layer: ParagraphLayer, prefix: string): string {
  const idAttr = layer.id ? ` id="${escapeHtml(layer.id)}"` : '';
  if (layer.fragments && layer.fragments.length > 0) {
    const inner = layer.fragments.map((f) => renderFragment(f)).join('');
    return `<p class="${prefix}"${idAttr}>${inner}</p>`;
  }
  return `<p class="${prefix}"${idAttr}>${escapeHtml(layer.text)}</p>`;
}

function renderLink(layer: LinkLayer, prefix: string): string {
  const idAttr = layer.id ? ` id="${escapeHtml(layer.id)}"` : '';
  const href = escapeHtml(layer.href);
  const target = layer.target ? ` target="${escapeHtml(layer.target)}"` : '';
  return `<a class="${prefix}"${idAttr} href="${href}"${target}>${escapeHtml(layer.text)}</a>`;
}

function renderImage(layer: ImageLayer, prefix: string): string {
  const idAttr = layer.id ? ` id="${escapeHtml(layer.id)}"` : '';
  const src = escapeHtml(layer.src);
  const alt = escapeHtml(layer.alt);
  const width = typeof layer.width === 'number' ? ` width="${layer.width}"` : '';
  const height = typeof layer.height === 'number' ? ` height="${layer.height}"` : '';
  const style = layer.object_fit ? ` style="object-fit: ${escapeHtml(layer.object_fit)};"` : '';
  return `<img class="${prefix}"${idAttr} src="${src}" alt="${alt}"${width}${height}${style} />`;
}

function renderInput(layer: InputLayer, prefix: string): string {
  const idAttr = layer.id ? ` id="${escapeHtml(layer.id)}"` : '';
  const name = layer.name ? ` name="${escapeHtml(layer.name)}"` : '';
  const placeholder = layer.placeholder ? ` placeholder="${escapeHtml(layer.placeholder)}"` : '';
  return `<input class="${prefix}"${idAttr} type="${layer.input_type}"${name}${placeholder} />`;
}

function renderList(layer: ListLayer, prefix: string): string {
  const idAttr = layer.id ? ` id="${escapeHtml(layer.id)}"` : '';
  const tag = layer.variant === 'ol' ? 'ol' : 'ul';
  const items = layer.items.map((it) => `<li>${escapeHtml(it.text)}</li>`).join('\n');
  return `<${tag} class="${prefix}"${idAttr}>\n${items}\n</${tag}>`;
}

function renderFragment(f: import('./types.js').Fragment): string {
  if (f.tag === 'br') return '<br />';
  const attrs = f.attrs
    ? ' ' +
      Object.entries(f.attrs)
        .map(([k, v]) => `${escapeHtml(k)}="${escapeHtml(v)}"`)
        .join(' ')
    : '';
  const text = f.text ? escapeHtml(f.text) : '';
  return `<${f.tag}${attrs}>${text}</${f.tag}>`;
}

// ─────────────────────────────────────────────────────────────────────────────
// HTML wrapper
// ─────────────────────────────────────────────────────────────────────────────

function wrapHtml(body: string, css: string, meta: RenderMeta | null): string {
  const version = meta?.version ?? DEFAULT_VERSION;
  const sourcePath = meta?.sourcePath;
  const comment = sourcePath
    ? `<!-- generated by agentloupe ${version} from ${sourcePath} -->\n`
    : '';
  const cssBlock = `<style>\n${css}</style>`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>agentloupe</title>
${cssBlock}
</head>
<body>
${comment}${body}
</body>
</html>
`;
}

// ─────────────────────────────────────────────────────────────────────────────
// HTML / CSS escaping
// ─────────────────────────────────────────────────────────────────────────────

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeCssValue(s: string): string {
  // CSS values are not escaped aggressively; just remove dangerous chars.
  // For v0.1 we trust the validated inputs.
  return s.replace(/[<>]/g, '');
}

// ─────────────────────────────────────────────────────────────────────────────
// Defaults
// ─────────────────────────────────────────────────────────────────────────────

function defaultFontFamily(): string {
  return 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
}

function defaultColor(): string {
  return '#222';
}
