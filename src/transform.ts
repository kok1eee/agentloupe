/**
 * transform grammar — design v0.4 §3.3 (Locked).
 *
 * Transforms are structured objects. Each entry is exactly one CSS transform
 * function with one numeric value. We parse, validate, and re-serialize so
 * the spec never reaches the renderer as raw user input.
 *
 * Whitelist:
 *   - Functions: translate, translateX, translateY, translate3d,
 *     scale, scaleX, scaleY, rotate, rotateX, rotateY, rotateZ,
 *     skew, skewX, skewY
 *   - Units: px | % (length) ; deg | rad | turn (angle)
 *   - Numbers: finite (no NaN, no Infinity)
 *
 * Rejected:
 *   - url(), var(), calc(), attr(), ";", comma (attribute break), matrix*
 *   - Out-of-whitelist functions and units
 */

import { SpecError } from './errors.js';
import type { TransformEntry } from './types.js';

/**
 * Allowed transform function names.
 */
export const TRANSFORM_FUNCTIONS = [
  'translate',
  'translateX',
  'translateY',
  'translate3d',
  'scale',
  'scaleX',
  'scaleY',
  'rotate',
  'rotateX',
  'rotateY',
  'rotateZ',
  'skew',
  'skewX',
  'skewY',
] as const;
export type TransformFunction = (typeof TRANSFORM_FUNCTIONS)[number];

/**
 * Allowed length units.
 */
export const LENGTH_UNITS = ['px', '%'] as const;
export type LengthUnit = (typeof LENGTH_UNITS)[number];

/**
 * Allowed angle units.
 */
export const ANGLE_UNITS = ['deg', 'rad', 'turn'] as const;
export type AngleUnit = (typeof ANGLE_UNITS)[number];

/**
 * Functions that take a length value (with unit).
 */
export const LENGTH_FUNCTIONS: ReadonlySet<TransformFunction> = new Set([
  'translate',
  'translateX',
  'translateY',
  'translate3d',
]);

/**
 * Functions that take an angle value (with unit).
 */
export const ANGLE_FUNCTIONS: ReadonlySet<TransformFunction> = new Set([
  'rotate',
  'rotateX',
  'rotateY',
  'rotateZ',
  'skew',
  'skewX',
  'skewY',
]);

/**
 * Functions that take a unitless number.
 */
export const NUMBER_FUNCTIONS: ReadonlySet<TransformFunction> = new Set([
  'scale',
  'scaleX',
  'scaleY',
]);

/**
 * Validate a single transform entry. Returns the entry if valid, throws SpecError otherwise.
 *
 * Allowed entries:
 *   - { <function>: number, unit: 'px' | '%' }      for length functions
 *   - { translate3d: [n, n, n], unit: 'px' | '%' } for translate3d
 *   - { <function>: number, unit: 'deg' | 'rad' | 'turn' } for angle functions
 *   - { <function>: number }                        for unitless scale
 */
export function validateTransformEntry(
  entry: unknown,
  path: string,
): TransformEntry {
  if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
    throw new SpecError({
      code: 'invalid_transform',
      path,
      value: entry,
      expected: 'object with single transform function',
      fix: 'Each transform entry must be { function_name: value, unit?: unit }. Example: { translateX: 20, unit: "px" }.',
    });
  }
  const obj = entry as Record<string, unknown>;
  const keys = Object.keys(obj);

  // Separate function keys from the optional `unit` key.
  const functionKeys = keys.filter((k) => k !== 'unit');
  const unitKey = obj.unit;

  if (functionKeys.length !== 1) {
    throw new SpecError({
      code: 'invalid_transform',
      path,
      value: entry,
      expected: 'exactly one transform function per entry',
      fix: `Entry has ${functionKeys.length} function keys (${functionKeys.join(', ')}). Each transform entry must have exactly one function. Split into multiple entries.`,
    });
  }
  const fnName = functionKeys[0] as string;
  if (!TRANSFORM_FUNCTIONS.includes(fnName as TransformFunction)) {
    throw new SpecError({
      code: 'invalid_transform',
      path,
      value: entry,
      expected: `one of ${TRANSFORM_FUNCTIONS.join(', ')}`,
      fix: `"${fnName}" is not allowed. Use translate, translateX/Y/3d, scale/X/Y, rotate/X/Y/Z, skew/X/Y. matrix* is not allowed in v0.1.`,
    });
  }
  const fn = fnName as TransformFunction;
  const value = obj[fnName];

  if (LENGTH_FUNCTIONS.has(fn)) {
    if (fn === 'translate3d') {
      if (!Array.isArray(value) || value.length !== 3) {
        throw new SpecError({
          code: 'invalid_transform',
          path,
          value,
          expected: '[number, number, number] for translate3d',
          fix: 'translate3d requires three numeric values: [x, y, z].',
        });
      }
      for (let i = 0; i < 3; i++) {
        const v = value[i];
        if (typeof v !== 'number' || !Number.isFinite(v)) {
          throw new SpecError({
            code: 'invalid_transform',
            path,
            value,
            expected: 'finite numeric values',
            fix: `translate3d[${i}] must be a finite number. Got ${v}.`,
          });
        }
      }
      if (typeof unitKey !== 'string' || !LENGTH_UNITS.includes(unitKey as LengthUnit)) {
        throw new SpecError({
          code: 'invalid_transform',
          path,
          value: entry,
          expected: `unit: ${LENGTH_UNITS.join(' | ')}`,
          fix: `translate3d requires unit "px" or "%". Got "${unitKey}".`,
        });
      }
      return { translate3d: value as [number, number, number], unit: unitKey as LengthUnit };
    }
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new SpecError({
        code: 'invalid_transform',
        path,
        value,
        expected: 'finite number',
        fix: `${fn} must be a finite number. Got ${value}.`,
      });
    }
    if (typeof unitKey !== 'string' || !LENGTH_UNITS.includes(unitKey as LengthUnit)) {
      throw new SpecError({
        code: 'invalid_transform',
        path,
        value: entry,
        expected: `unit: ${LENGTH_UNITS.join(' | ')}`,
        fix: `${fn} requires unit "px" or "%". Got "${unitKey}".`,
      });
    }
    return { [fn]: value as number, unit: unitKey as LengthUnit } as TransformEntry;
  }

  if (ANGLE_FUNCTIONS.has(fn)) {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new SpecError({
        code: 'invalid_transform',
        path,
        value,
        expected: 'finite number',
        fix: `${fn} must be a finite number. Got ${value}.`,
      });
    }
    if (typeof unitKey !== 'string' || !ANGLE_UNITS.includes(unitKey as AngleUnit)) {
      throw new SpecError({
        code: 'invalid_transform',
        path,
        value: entry,
        expected: `unit: ${ANGLE_UNITS.join(' | ')}`,
        fix: `${fn} requires unit "deg", "rad", or "turn". Got "${unitKey}".`,
      });
    }
    return { [fn]: value as number, unit: unitKey as AngleUnit } as TransformEntry;
  }

  if (NUMBER_FUNCTIONS.has(fn)) {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new SpecError({
        code: 'invalid_transform',
        path,
        value,
        expected: 'finite number',
        fix: `${fn} must be a finite number. Got ${value}.`,
      });
    }
    if (unitKey !== undefined) {
      throw new SpecError({
        code: 'invalid_transform',
        path,
        value: entry,
        expected: 'no unit (scale is unitless)',
        fix: `${fn} does not take a unit. Remove "unit": "${unitKey}".`,
      });
    }
    return { [fn]: value as number } as TransformEntry;
  }

  // Exhaustiveness guard
  throw new SpecError({
    code: 'invalid_transform',
    path,
    value: entry,
    expected: 'transform entry',
    fix: 'Unknown transform function.',
  });
}

/**
 * Validate an array of transform entries.
 */
export function validateTransforms(
  entries: unknown,
  path: string,
): TransformEntry[] {
  if (entries === undefined || entries === null) return [];
  if (!Array.isArray(entries)) {
    throw new SpecError({
      code: 'invalid_transform',
      path,
      value: entries,
      expected: 'array of transform entries',
      fix: 'transform must be an array. Example: transform: [{ translateX: 20, unit: "px" }, { rotate: 12, unit: "deg" }].',
    });
  }
  return entries.map((e, i) => validateTransformEntry(e, `${path}/${i}`));
}

/**
 * Serialize a transform entry to a CSS value string.
 *
 * The output is the inside of `transform: ...` (no leading/trailing space).
 */
export function serializeTransformEntry(entry: TransformEntry): string {
  if ('translate3d' in entry) {
    const [x, y, z] = entry.translate3d;
    return `translate3d(${x}${entry.unit}, ${y}${entry.unit}, ${z}${entry.unit})`;
  }
  for (const fn of LENGTH_FUNCTIONS) {
    if (fn === 'translate3d') continue;
    if (fn in entry) {
      const value = (entry as Record<string, unknown>)[fn];
      const unit = 'unit' in entry ? entry.unit : '';
      return `${fn}(${value}${unit})`;
    }
  }
  for (const fn of ANGLE_FUNCTIONS) {
    if (fn in entry) {
      const value = (entry as Record<string, unknown>)[fn];
      const unit = 'unit' in entry ? entry.unit : '';
      return `${fn}(${value}${unit})`;
    }
  }
  for (const fn of NUMBER_FUNCTIONS) {
    if (fn in entry) {
      const value = (entry as Record<string, unknown>)[fn];
      return `${fn}(${value})`;
    }
  }
  throw new Error('unreachable: empty transform entry');
}

/**
 * Serialize a transform array to a CSS `transform` value.
 */
export function serializeTransforms(entries: TransformEntry[]): string {
  if (entries.length === 0) return '';
  return entries.map(serializeTransformEntry).join(' ');
}
