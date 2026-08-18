/**
 * spec parser + strict validator — design v0.4 §3.0-3.5.
 *
 * Pipeline:
 *   1. Parse input (YAML or JSON, auto-detected)
 *   2. Validate structure (all errors in one pass)
 *   3. Validate values (transform, fragments, box_shadow, color, URL scheme)
 *
 * Errors are collected and returned as an array; callers decide whether to
 * throw / exit / print.
 */

import * as YAML from 'yaml';
import { parseBoxShadow, parseColor } from './box_shadow.js';
import { levenshtein, SpecError } from './errors.js';
import { isAllowedUrl, validateFragments } from './fragment.js';
import { validateTransforms } from './transform.js';
import type {
  BoxLayer,
  GridSpec,
  HeadingLayer,
  ImageLayer,
  InputLayer,
  Layer,
  LinkLayer,
  ListLayer,
  ParagraphLayer,
  Spec,
} from './types.js';

/**
 * Known top-level keys for Spec.
 */
const SPEC_KEYS = new Set(['layers']);

/**
 * Per-layer-type known keys. Used for unknown_field detection.
 */
const LAYER_KEYS: Record<string, ReadonlySet<string>> = {
  box: new Set([
    'type',
    'id',
    'grid',
    'background',
    'radius',
    'box_shadow',
    'pad',
    'gap',
    'transform',
    'fragments',
    'children',
  ]),
  heading: new Set(['type', 'id', 'grid', 'text', 'size', 'weight', 'color', 'align', 'transform']),
  paragraph: new Set([
    'type',
    'id',
    'grid',
    'text',
    'size',
    'color',
    'align',
    'transform',
    'fragments',
  ]),
  link: new Set(['type', 'id', 'grid', 'text', 'href', 'variant', 'target', 'transform']),
  image: new Set([
    'type',
    'id',
    'grid',
    'src',
    'alt',
    'width',
    'height',
    'object_fit',
    'transform',
  ]),
  input: new Set(['type', 'id', 'grid', 'input_type', 'placeholder', 'name', 'transform']),
  list: new Set(['type', 'id', 'grid', 'variant', 'items', 'transform']),
};

/**
 * Forbidden field names (v0.1 dropped: text, card, bg, view, class, animation, notes).
 * Plus universal attrs that are forbidden in fragments.
 */
const FORBIDDEN_TOP_LEVEL = new Set(['view', 'notes', 'card', 'text', 'bg', 'class', 'animation']);

/**
 * Detect input format from content. JSON if starts with `{` or `[`,
 * otherwise YAML.
 */
export function detectFormat(content: string): 'json' | 'yaml' {
  const trimmed = content.trimStart();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) return 'json';
  return 'yaml';
}

/**
 * Parse input string into a JS object. Auto-detects JSON vs YAML.
 */
export function parseInput(content: string, path = ''): unknown {
  const format = detectFormat(content);
  if (format === 'json') {
    try {
      return JSON.parse(content);
    } catch (e) {
      throw new SpecError({
        code: 'json_parse_error',
        path,
        value: content.slice(0, 80),
        expected: 'valid JSON',
        fix: `JSON parse error: ${(e as Error).message}. Check for trailing commas or unquoted keys.`,
      });
    }
  }
  try {
    return YAML.parse(content, {
      strict: true,
      prettyErrors: true,
      merge: false,
      version: '1.2',
    });
  } catch (e) {
    throw new SpecError({
      code: 'yaml_parse_error',
      path,
      value: content.slice(0, 80),
      expected: 'valid YAML',
      fix: `YAML parse error: ${(e as Error).message}. Watch for tabs, indent, or unquoted boolean-like strings ("no", "yes").`,
    });
  }
}

/**
 * Suggest the closest known key for unknown_field.
 */
function suggestClosest(unknown: string, known: ReadonlySet<string>): string | null {
  let best: string | null = null;
  let bestDist = Infinity;
  for (const k of known) {
    const d = levenshtein(unknown, k);
    if (d <= 2 && d < bestDist) {
      best = k;
      bestDist = d;
    }
  }
  return best;
}

/**
 * Check keys of an object against a known set. Returns errors for unknown fields.
 */
function checkKeys(
  obj: Record<string, unknown>,
  known: ReadonlySet<string>,
  path: string,
  errors: SpecError[],
): void {
  for (const key of Object.keys(obj)) {
    if (key === 'type') continue; // discriminator, not a field
    if (!known.has(key)) {
      const suggestion = suggestClosest(key, known);
      const fix = suggestion
        ? `Rename "${key}" to "${suggestion}".`
        : `Remove unknown field "${key}".`;
      errors.push(
        new SpecError({
          code: 'unknown_field',
          path,
          value: key,
          expected: `one of ${[...known].join(', ')}`,
          fix,
        }),
      );
    }
  }
}

/**
 * Check forbidden fields at top level.
 */
function checkForbiddenTopLevel(
  obj: Record<string, unknown>,
  path: string,
  errors: SpecError[],
): void {
  for (const key of Object.keys(obj)) {
    if (FORBIDDEN_TOP_LEVEL.has(key)) {
      const renameMap: Record<string, string> = {
        view: '(removed in v0.1; use views[] in v0.2)',
        notes: '(removed in v0.1)',
        card: 'box + preset name',
        text: 'box (universal container)',
        bg: 'background',
        class: '(forbidden on fragments in v0.1)',
        animation: '(forbidden in v0.1)',
      };
      const fix = `Field "${key}" was removed in v0.1. ${renameMap[key] ?? 'Drop it.'}`;
      errors.push(
        new SpecError({
          code: 'forbidden_field',
          path,
          value: key,
          expected: 'allowed top-level keys',
          fix,
        }),
      );
    }
  }
}

/**
 * Validate a grid spec.
 */
function validateGrid(g: unknown, path: string, errors: SpecError[]): GridSpec {
  const grid: GridSpec = { col: 1, span: 1 };
  if (g === undefined) return grid;
  if (typeof g !== 'object' || g === null || Array.isArray(g)) {
    errors.push(
      new SpecError({
        code: 'invalid_grid',
        path,
        value: g,
        expected: 'object { cols?, col, span, gap? }',
        fix: 'grid must be an object like { cols: 12, col: 1, span: 4, gap: 16 }.',
      }),
    );
    return grid;
  }
  const obj = g as Record<string, unknown>;
  const gridKeys = new Set(['cols', 'col', 'span', 'gap']);
  checkKeys(obj, gridKeys, path, errors);

  if (typeof obj.cols !== 'undefined') {
    if (typeof obj.cols !== 'number' || !Number.isFinite(obj.cols) || obj.cols < 1) {
      errors.push(
        new SpecError({
          code: 'invalid_grid',
          path: `${path}/cols`,
          value: obj.cols,
          expected: 'positive integer',
          fix: 'grid.cols must be a positive integer (e.g., 12).',
        }),
      );
    } else {
      grid.cols = obj.cols;
    }
  }
  if (typeof obj.col !== 'number' || !Number.isFinite(obj.col) || obj.col < 1) {
    errors.push(
      new SpecError({
        code: 'invalid_grid',
        path: `${path}/col`,
        value: obj.col,
        expected: 'positive integer (1-indexed)',
        fix: 'grid.col is 1-indexed. First column is 1, not 0.',
      }),
    );
  } else {
    grid.col = obj.col;
  }
  if (typeof obj.span !== 'number' || !Number.isFinite(obj.span) || obj.span < 1) {
    errors.push(
      new SpecError({
        code: 'invalid_grid',
        path: `${path}/span`,
        value: obj.span,
        expected: 'positive integer',
        fix: 'grid.span must be a positive integer.',
      }),
    );
  } else {
    grid.span = obj.span;
  }
  if (typeof obj.gap !== 'undefined') {
    if (typeof obj.gap !== 'number' || !Number.isFinite(obj.gap) || obj.gap < 0) {
      errors.push(
        new SpecError({
          code: 'invalid_grid',
          path: `${path}/gap`,
          value: obj.gap,
          expected: 'non-negative integer',
          fix: 'grid.gap must be a non-negative integer (in px).',
        }),
      );
    } else {
      grid.gap = obj.gap;
    }
  }
  return grid;
}

/**
 * Validate a Layer of a given type. Returns the layer or pushes errors.
 */
function validateLayer(
  layer: unknown,
  index: number,
  path: string,
  errors: SpecError[],
): Layer | null {
  if (typeof layer !== 'object' || layer === null || Array.isArray(layer)) {
    errors.push(
      new SpecError({
        code: 'invalid_field_type',
        path,
        value: layer,
        expected: 'object',
        fix: 'Each layer must be an object like { type: "box", ... }.',
      }),
    );
    return null;
  }
  const obj = layer as Record<string, unknown>;
  const type = obj.type as string | undefined;

  if (typeof type !== 'string') {
    errors.push(
      new SpecError({
        code: 'missing_required_field',
        path: `${path}/${index}`,
        value: obj,
        expected: 'type: <layer type>',
        fix: 'Each layer must have a "type" field (one of box, heading, paragraph, link, image, input, list).',
      }),
    );
    return null;
  }

  const knownKeys = LAYER_KEYS[type];
  if (!knownKeys) {
    errors.push(
      new SpecError({
        code: 'unknown_field',
        path: `${path}/${index}/type`,
        value: type,
        expected: `one of ${Object.keys(LAYER_KEYS).join(', ')}`,
        fix: `Unknown layer type "${type}". Use one of: ${Object.keys(LAYER_KEYS).join(', ')}.`,
      }),
    );
    return null;
  }

  const layerPath = `${path}/${index}`;
  checkKeys(obj, knownKeys, layerPath, errors);

  switch (type) {
    case 'box':
      return validateBoxLayer(obj, layerPath, errors);
    case 'heading':
      return validateHeadingLayer(obj, layerPath, errors);
    case 'paragraph':
      return validateParagraphLayer(obj, layerPath, errors);
    case 'link':
      return validateLinkLayer(obj, layerPath, errors);
    case 'image':
      return validateImageLayer(obj, layerPath, errors);
    case 'input':
      return validateInputLayer(obj, layerPath, errors);
    case 'list':
      return validateListLayer(obj, layerPath, errors);
    default:
      return null;
  }
}

function validateStringField(
  obj: Record<string, unknown>,
  field: string,
  path: string,
  errors: SpecError[],
  required: boolean,
): string | undefined {
  const v = obj[field];
  if (v === undefined) {
    if (required) {
      errors.push(
        new SpecError({
          code: 'missing_required_field',
          path: `${path}/${field}`,
          value: v,
          expected: 'string',
          fix: `Field "${field}" is required.`,
        }),
      );
    }
    return undefined;
  }
  if (typeof v !== 'string') {
    errors.push(
      new SpecError({
        code: 'invalid_field_type',
        path: `${path}/${field}`,
        value: v,
        expected: 'string',
        fix: `Field "${field}" must be a string.`,
      }),
    );
    return undefined;
  }
  return v;
}

function validateBoxLayer(
  obj: Record<string, unknown>,
  path: string,
  errors: SpecError[],
): BoxLayer {
  const layer: BoxLayer = { type: 'box' };
  if (typeof obj.id === 'string') layer.id = obj.id;
  layer.grid = validateGrid(obj.grid, `${path}/grid`, errors);
  if (typeof obj.background !== 'undefined') {
    try {
      parseColor(obj.background, `${path}/background`);
      layer.background = obj.background as string;
    } catch (e) {
      errors.push(e as SpecError);
    }
  }
  if (typeof obj.radius !== 'undefined') {
    if (typeof obj.radius !== 'number' || !Number.isFinite(obj.radius) || obj.radius < 0) {
      errors.push(
        new SpecError({
          code: 'invalid_field_type',
          path: `${path}/radius`,
          value: obj.radius,
          expected: 'non-negative number',
          fix: 'radius must be a non-negative number (in px).',
        }),
      );
    } else {
      layer.radius = obj.radius;
    }
  }
  if (typeof obj.box_shadow !== 'undefined') {
    try {
      parseBoxShadow(obj.box_shadow, `${path}/box_shadow`);
      layer.box_shadow = obj.box_shadow as string;
    } catch (e) {
      errors.push(e as SpecError);
    }
  }
  if (typeof obj.pad !== 'undefined') {
    if (typeof obj.pad !== 'number' || !Number.isFinite(obj.pad) || obj.pad < 0) {
      errors.push(
        new SpecError({
          code: 'invalid_field_type',
          path: `${path}/pad`,
          value: obj.pad,
          expected: 'non-negative number',
          fix: 'pad must be a non-negative number (in px).',
        }),
      );
    } else {
      layer.pad = obj.pad;
    }
  }
  if (typeof obj.gap !== 'undefined') {
    if (typeof obj.gap !== 'number' || !Number.isFinite(obj.gap) || obj.gap < 0) {
      errors.push(
        new SpecError({
          code: 'invalid_field_type',
          path: `${path}/gap`,
          value: obj.gap,
          expected: 'non-negative number',
          fix: 'gap must be a non-negative number (in px).',
        }),
      );
    } else {
      layer.gap = obj.gap;
    }
  }
  if (typeof obj.transform !== 'undefined') {
    try {
      layer.transform = validateTransforms(obj.transform, `${path}/transform`);
    } catch (e) {
      errors.push(e as SpecError);
    }
  }
  if (typeof obj.fragments !== 'undefined') {
    try {
      layer.fragments = validateFragments(obj.fragments, `${path}/fragments`);
    } catch (e) {
      errors.push(e as SpecError);
    }
  }
  if (typeof obj.children !== 'undefined') {
    if (!Array.isArray(obj.children)) {
      errors.push(
        new SpecError({
          code: 'invalid_field_type',
          path: `${path}/children`,
          value: obj.children,
          expected: 'array',
          fix: 'children must be an array of layer objects.',
        }),
      );
    } else {
      const children: Layer[] = [];
      for (let i = 0; i < obj.children.length; i++) {
        const child = validateLayer(obj.children[i], i, `${path}/children`, errors);
        if (child) children.push(child);
      }
      layer.children = children;
    }
  }
  return layer;
}

function validateHeadingLayer(
  obj: Record<string, unknown>,
  path: string,
  errors: SpecError[],
): HeadingLayer {
  const layer: HeadingLayer = { type: 'heading', text: '', size: 32, weight: 700 };
  if (typeof obj.id === 'string') layer.id = obj.id;
  layer.grid = validateGrid(obj.grid, `${path}/grid`, errors);
  layer.text = validateStringField(obj, 'text', path, errors, true) ?? '';
  if (typeof obj.size !== 'undefined') {
    if (typeof obj.size !== 'number' || !Number.isFinite(obj.size) || obj.size <= 0) {
      errors.push(
        new SpecError({
          code: 'invalid_field_type',
          path: `${path}/size`,
          value: obj.size,
          expected: 'positive number',
          fix: 'size must be a positive number (in px).',
        }),
      );
    } else {
      layer.size = obj.size;
    }
  }
  if (typeof obj.weight !== 'undefined') {
    if (typeof obj.weight !== 'number' || !Number.isFinite(obj.weight)) {
      errors.push(
        new SpecError({
          code: 'invalid_field_type',
          path: `${path}/weight`,
          value: obj.weight,
          expected: 'number',
          fix: 'weight must be a number (font-weight: 100-900).',
        }),
      );
    } else {
      layer.weight = obj.weight;
    }
  }
  if (typeof obj.color !== 'undefined') {
    try {
      parseColor(obj.color, `${path}/color`);
      layer.color = obj.color as string;
    } catch (e) {
      errors.push(e as SpecError);
    }
  }
  if (typeof obj.align !== 'undefined') {
    if (obj.align !== 'left' && obj.align !== 'center' && obj.align !== 'right') {
      errors.push(
        new SpecError({
          code: 'invalid_enum_value',
          path: `${path}/align`,
          value: obj.align,
          expected: 'left | center | right',
          fix: 'align must be one of: left, center, right.',
        }),
      );
    } else {
      layer.align = obj.align;
    }
  }
  if (typeof obj.transform !== 'undefined') {
    try {
      layer.transform = validateTransforms(obj.transform, `${path}/transform`);
    } catch (e) {
      errors.push(e as SpecError);
    }
  }
  return layer;
}

function validateParagraphLayer(
  obj: Record<string, unknown>,
  path: string,
  errors: SpecError[],
): ParagraphLayer {
  const layer: ParagraphLayer = { type: 'paragraph', text: '', size: 16 };
  if (typeof obj.id === 'string') layer.id = obj.id;
  layer.grid = validateGrid(obj.grid, `${path}/grid`, errors);
  layer.text = validateStringField(obj, 'text', path, errors, true) ?? '';
  if (typeof obj.size !== 'undefined') {
    if (typeof obj.size !== 'number' || !Number.isFinite(obj.size) || obj.size <= 0) {
      errors.push(
        new SpecError({
          code: 'invalid_field_type',
          path: `${path}/size`,
          value: obj.size,
          expected: 'positive number',
          fix: 'size must be a positive number (in px).',
        }),
      );
    } else {
      layer.size = obj.size;
    }
  }
  if (typeof obj.color !== 'undefined') {
    try {
      parseColor(obj.color, `${path}/color`);
      layer.color = obj.color as string;
    } catch (e) {
      errors.push(e as SpecError);
    }
  }
  if (typeof obj.align !== 'undefined') {
    if (obj.align !== 'left' && obj.align !== 'center' && obj.align !== 'right') {
      errors.push(
        new SpecError({
          code: 'invalid_enum_value',
          path: `${path}/align`,
          value: obj.align,
          expected: 'left | center | right',
          fix: 'align must be one of: left, center, right.',
        }),
      );
    } else {
      layer.align = obj.align;
    }
  }
  if (typeof obj.transform !== 'undefined') {
    try {
      layer.transform = validateTransforms(obj.transform, `${path}/transform`);
    } catch (e) {
      errors.push(e as SpecError);
    }
  }
  if (typeof obj.fragments !== 'undefined') {
    try {
      layer.fragments = validateFragments(obj.fragments, `${path}/fragments`);
    } catch (e) {
      errors.push(e as SpecError);
    }
  }
  return layer;
}

function validateLinkLayer(
  obj: Record<string, unknown>,
  path: string,
  errors: SpecError[],
): LinkLayer {
  const layer: LinkLayer = { type: 'link', text: '', href: '' };
  if (typeof obj.id === 'string') layer.id = obj.id;
  layer.grid = validateGrid(obj.grid, `${path}/grid`, errors);
  layer.text = validateStringField(obj, 'text', path, errors, true) ?? '';
  layer.href = validateStringField(obj, 'href', path, errors, true) ?? '';
  if (typeof layer.href === 'string' && layer.href) {
    try {
      isAllowedUrl(layer.href, `${path}/href`);
    } catch (e) {
      errors.push(e as SpecError);
    }
  }
  if (typeof obj.variant !== 'undefined') {
    if (obj.variant !== 'inline' && obj.variant !== 'button') {
      errors.push(
        new SpecError({
          code: 'invalid_enum_value',
          path: `${path}/variant`,
          value: obj.variant,
          expected: 'inline | button',
          fix: 'variant must be one of: inline, button.',
        }),
      );
    } else {
      layer.variant = obj.variant;
    }
  }
  if (typeof obj.target !== 'undefined') {
    if (obj.target !== '_self' && obj.target !== '_blank') {
      errors.push(
        new SpecError({
          code: 'invalid_enum_value',
          path: `${path}/target`,
          value: obj.target,
          expected: '_self | _blank',
          fix: 'target must be one of: _self, _blank.',
        }),
      );
    } else {
      layer.target = obj.target;
    }
  }
  if (typeof obj.transform !== 'undefined') {
    try {
      layer.transform = validateTransforms(obj.transform, `${path}/transform`);
    } catch (e) {
      errors.push(e as SpecError);
    }
  }
  return layer;
}

function validateImageLayer(
  obj: Record<string, unknown>,
  path: string,
  errors: SpecError[],
): ImageLayer {
  const layer: ImageLayer = { type: 'image', src: '', alt: '' };
  if (typeof obj.id === 'string') layer.id = obj.id;
  layer.grid = validateGrid(obj.grid, `${path}/grid`, errors);
  layer.src = validateStringField(obj, 'src', path, errors, true) ?? '';
  if (typeof layer.src === 'string' && layer.src) {
    try {
      isAllowedUrl(layer.src, `${path}/src`);
    } catch (e) {
      errors.push(e as SpecError);
    }
  }
  layer.alt = validateStringField(obj, 'alt', path, errors, true) ?? '';
  if (typeof obj.width !== 'undefined') {
    if (typeof obj.width !== 'number' || !Number.isFinite(obj.width) || obj.width <= 0) {
      errors.push(
        new SpecError({
          code: 'invalid_field_type',
          path: `${path}/width`,
          value: obj.width,
          expected: 'positive number',
          fix: 'width must be a positive number.',
        }),
      );
    } else {
      layer.width = obj.width;
    }
  }
  if (typeof obj.height !== 'undefined') {
    if (typeof obj.height !== 'number' || !Number.isFinite(obj.height) || obj.height <= 0) {
      errors.push(
        new SpecError({
          code: 'invalid_field_type',
          path: `${path}/height`,
          value: obj.height,
          expected: 'positive number',
          fix: 'height must be a positive number.',
        }),
      );
    } else {
      layer.height = obj.height;
    }
  }
  if (typeof obj.object_fit !== 'undefined') {
    const valid = ['cover', 'contain', 'fill', 'none', 'scale-down'];
    if (typeof obj.object_fit !== 'string' || !valid.includes(obj.object_fit)) {
      errors.push(
        new SpecError({
          code: 'invalid_enum_value',
          path: `${path}/object_fit`,
          value: obj.object_fit,
          expected: valid.join(' | '),
          fix: `object_fit must be one of: ${valid.join(', ')}.`,
        }),
      );
    } else {
      layer.object_fit = obj.object_fit as ImageLayer['object_fit'];
    }
  }
  if (typeof obj.transform !== 'undefined') {
    try {
      layer.transform = validateTransforms(obj.transform, `${path}/transform`);
    } catch (e) {
      errors.push(e as SpecError);
    }
  }
  return layer;
}

function validateInputLayer(
  obj: Record<string, unknown>,
  path: string,
  errors: SpecError[],
): InputLayer {
  const layer: InputLayer = { type: 'input', input_type: 'text' };
  if (typeof obj.id === 'string') layer.id = obj.id;
  layer.grid = validateGrid(obj.grid, `${path}/grid`, errors);
  if (typeof obj.input_type !== 'undefined') {
    if (obj.input_type !== 'text' && obj.input_type !== 'email' && obj.input_type !== 'password') {
      errors.push(
        new SpecError({
          code: 'invalid_enum_value',
          path: `${path}/input_type`,
          value: obj.input_type,
          expected: 'text | email | password',
          fix: 'input_type must be one of: text, email, password.',
        }),
      );
    } else {
      layer.input_type = obj.input_type;
    }
  }
  if (typeof obj.placeholder !== 'undefined') {
    layer.placeholder = validateStringField(obj, 'placeholder', path, errors, false);
  }
  if (typeof obj.name !== 'undefined') {
    layer.name = validateStringField(obj, 'name', path, errors, false);
  }
  if (typeof obj.transform !== 'undefined') {
    try {
      layer.transform = validateTransforms(obj.transform, `${path}/transform`);
    } catch (e) {
      errors.push(e as SpecError);
    }
  }
  return layer;
}

function validateListLayer(
  obj: Record<string, unknown>,
  path: string,
  errors: SpecError[],
): ListLayer {
  const layer: ListLayer = { type: 'list', variant: 'ul', items: [] };
  if (typeof obj.id === 'string') layer.id = obj.id;
  layer.grid = validateGrid(obj.grid, `${path}/grid`, errors);
  if (typeof obj.variant !== 'undefined') {
    if (obj.variant !== 'ul' && obj.variant !== 'ol') {
      errors.push(
        new SpecError({
          code: 'invalid_enum_value',
          path: `${path}/variant`,
          value: obj.variant,
          expected: 'ul | ol',
          fix: 'variant must be one of: ul, ol.',
        }),
      );
    } else {
      layer.variant = obj.variant;
    }
  }
  if (typeof obj.items !== 'undefined') {
    if (!Array.isArray(obj.items)) {
      errors.push(
        new SpecError({
          code: 'invalid_field_type',
          path: `${path}/items`,
          value: obj.items,
          expected: 'array of { text: string }',
          fix: 'items must be an array of { text: string } objects.',
        }),
      );
    } else {
      const items: ListLayer['items'] = [];
      for (let i = 0; i < obj.items.length; i++) {
        const it = obj.items[i];
        if (typeof it !== 'object' || it === null || Array.isArray(it)) {
          errors.push(
            new SpecError({
              code: 'invalid_field_type',
              path: `${path}/items/${i}`,
              value: it,
              expected: 'object',
              fix: 'Each item must be an object like { text: "..." }.',
            }),
          );
        } else {
          const itObj = it as Record<string, unknown>;
          const itemKeys = new Set(['text']);
          checkKeys(itObj, itemKeys, `${path}/items/${i}`, errors);
          if (typeof itObj.text !== 'string') {
            errors.push(
              new SpecError({
                code: 'invalid_field_type',
                path: `${path}/items/${i}/text`,
                value: itObj.text,
                expected: 'string',
                fix: 'Item text must be a string.',
              }),
            );
          } else {
            items.push({ text: itObj.text });
          }
        }
      }
      layer.items = items;
    }
  }
  if (typeof obj.transform !== 'undefined') {
    try {
      layer.transform = validateTransforms(obj.transform, `${path}/transform`);
    } catch (e) {
      errors.push(e as SpecError);
    }
  }
  return layer;
}

/**
 * Validate a complete Spec. Returns { spec, errors } — errors are collected
 * in one pass, even if multiple errors exist.
 */
export function validateSpec(input: unknown): { spec: Spec; errors: SpecError[] } {
  const errors: SpecError[] = [];

  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    errors.push(
      new SpecError({
        code: 'invalid_field_type',
        path: '',
        value: input,
        expected: 'object',
        fix: 'Spec must be a YAML/JSON object with a "layers" array.',
      }),
    );
    return { spec: { layers: [] }, errors };
  }

  const obj = input as Record<string, unknown>;
  checkForbiddenTopLevel(obj, '', errors);
  checkKeys(obj, SPEC_KEYS, '', errors);

  const layersValue = obj.layers;
  if (!Array.isArray(layersValue)) {
    errors.push(
      new SpecError({
        code: 'missing_required_field',
        path: '/layers',
        value: layersValue,
        expected: 'array',
        fix: 'spec must have a "layers" array.',
      }),
    );
    return { spec: { layers: [] }, errors };
  }

  const layers: Layer[] = [];
  for (let i = 0; i < layersValue.length; i++) {
    const layer = validateLayer(layersValue[i], i, '/layers', errors);
    if (layer) layers.push(layer);
  }
  return { spec: { layers }, errors };
}

/**
 * Convenience: parse content + validate in one call.
 */
export function loadSpec(content: string): { spec: Spec; errors: SpecError[] } {
  let parsed: unknown;
  try {
    parsed = parseInput(content);
  } catch (e) {
    if (e instanceof SpecError) {
      return { spec: { layers: [] }, errors: [e] };
    }
    throw e;
  }
  return validateSpec(parsed);
}
