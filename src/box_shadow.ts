/**
 * box_shadow grammar — design v0.4 §3.3 (Locked).
 *
 * Format: `<offset-x>px <offset-y>px <blur>px [<spread>px] <color>`
 *
 * - 4-arg form (with spread) or 3-arg form (without spread) accepted.
 * - All lengths must have `px` unit. Negative offsets allowed.
 * - Color must be a hex shorthand (#RGB / #RGBA / #RRGGBB / #RRGGBBAA)
 *   or `rgb(...)` / `rgba(...)` with comma-separated values.
 * - Rejected: `inset`, `var(--...)`, `currentColor`, color keywords,
 *   comma-separated multi-shadow, `hsl(...)`, CSS Color 4 slash syntax.
 *
 * The regex is pinned at design v0.4. Any change is a breaking change.
 */

import { SpecError } from './errors.js';

/**
 * box_shadow regex (Locked).
 *
 * Captures: 1=x, 2=y, 3=blur, 4=spread (optional), 5=color.
 */
export const BOX_SHADOW_RE =
  /^(-?\d+(?:\.\d+)?px) (-?\d+(?:\.\d+)?px) (-?\d+(?:\.\d+)?px)(?: (-?\d+(?:\.\d+)?px))? ((?:#[0-9a-fA-F]{3,8})|rgba?\(\s*\d+(?:\.\d+)?\s*,\s*\d+(?:\.\d+)?\s*,\s*\d+(?:\.\d+)?(?:\s*,\s*\d+(?:\.\d+)?)?\s*\))$/;

/**
 * Color regex (Locked). Matches hex shorthand + rgb/rgba.
 */
export const COLOR_RE =
  /^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$|^rgba?\(\s*\d+(?:\.\d+)?\s*,\s*\d+(?:\.\d+)?\s*,\s*\d+(?:\.\d+)?(?:\s*,\s*\d+(?:\.\d+)?)?\s*\)$/;

/**
 * Parsed box_shadow structure.
 */
export interface BoxShadowParts {
  offsetX: number;
  offsetY: number;
  blur: number;
  spread?: number;
  color: string;
}

/**
 * Validate a box_shadow string and return parsed parts, or throw SpecError.
 */
export function parseBoxShadow(value: unknown, path = ''): BoxShadowParts {
  if (typeof value !== 'string') {
    throw new SpecError({
      code: 'invalid_box_shadow',
      path,
      value,
      expected: 'string',
      fix: 'box_shadow must be a string. Example: "0px 8px 24px 0px rgba(0, 0, 0, 0.08)".',
    });
  }
  const m = BOX_SHADOW_RE.exec(value);
  if (!m) {
    throw new SpecError({
      code: 'invalid_box_shadow',
      path,
      value,
      expected: '<offset-x>px <offset-y>px <blur>px [<spread>px] <color>',
      fix: 'Use 3-arg or 4-arg form with px units. Color must be #RGB/#RRGGBB/#RRGGBBAA or rgb(...)/rgba(...). Drop "inset", "var(--)", "currentColor", multi-shadow (commas).',
    });
  }
  const offsetX = parseFloat(m[1] ?? '0');
  const offsetY = parseFloat(m[2] ?? '0');
  const blur = parseFloat(m[3] ?? '0');
  const spread = m[4] ? parseFloat(m[4].trim()) : undefined;
  const color = m[5] ?? '';
  return { offsetX, offsetY, blur, spread, color };
}

/**
 * Validate a color string and return normalized form, or throw SpecError.
 */
export function parseColor(value: unknown, path = ''): string {
  if (typeof value !== 'string') {
    throw new SpecError({
      code: 'invalid_color',
      path,
      value,
      expected: 'string',
      fix: 'Color must be a string. Use #RGB / #RRGGBB / #RRGGBBAA / rgb(...) / rgba(...).',
    });
  }
  if (!COLOR_RE.test(value)) {
    throw new SpecError({
      code: 'invalid_color',
      path,
      value,
      expected: '#RGB / #RGBA / #RRGGBB / #RRGGBBAA / rgb(r,g,b) / rgba(r,g,b,a)',
      fix: 'Named colors, hsl(), var(--), and CSS Color 4 slash syntax are not supported in v0.1.',
    });
  }
  return value;
}

/**
 * Type guard for box_shadow strings. Use this for soft-validation,
 * parseBoxShadow for hard-fail validation.
 */
export function isValidBoxShadow(value: unknown): value is string {
  return typeof value === 'string' && BOX_SHADOW_RE.test(value);
}
