/**
 * SpecError — agentloupe's structured validation error.
 *
 * Mirrors pailow's SpecError philosophy: stable `code`, machine-readable
 * `path` (JSON Pointer), and an actionable `fix` hint. The `toJSON()`
 * method is the canonical serialization for `validate --json` and
 * the public library API.
 *
 * Reference: design v0.4 §3.5, §3.6.
 */

/**
 * A structural pointer to the location of the error in the spec.
 * Format: JSON Pointer (RFC 6901). Examples:
 *   "" (root)
 *   "/layers/0"
 *   "/layers/2/children/1/text"
 */
export type JsonPointer = string;

/**
 * Stable error codes. LLM agents parse these for routing.
 */
export type SpecErrorCode =
  | 'unknown_field'
  | 'forbidden_field'
  | 'invalid_box_shadow'
  | 'invalid_color'
  | 'invalid_transform'
  | 'invalid_grid'
  | 'invalid_url_scheme'
  | 'unsafe_fragment'
  | 'missing_required_field'
  | 'invalid_field_type'
  | 'invalid_enum_value'
  | 'too_many_args'
  | 'missing_spec'
  | 'spec_read_error'
  | 'output_write_error'
  | 'yaml_parse_error'
  | 'json_parse_error'
  | 'internal_error';

/**
 * Severity level, used by `validate --json` to classify the response.
 */
export type SpecErrorLevel = 'error' | 'warning';

/**
 * Structured spec error.
 *
 * Extends Error so `error.message` is set (used by `expect().toThrow(/regex/)`
 * and standard error inspection tooling).
 */
export class SpecError extends Error {
  readonly code: SpecErrorCode;
  readonly path: JsonPointer;
  readonly value: unknown;
  readonly expected: string;
  readonly fix: string;
  readonly level: SpecErrorLevel;

  constructor(init: {
    code: SpecErrorCode;
    path: JsonPointer;
    value: unknown;
    expected: string;
    fix: string;
    level?: SpecErrorLevel;
  }) {
    super(`[${init.code}] ${init.path}: ${init.fix}`);
    this.name = 'SpecError';
    this.code = init.code;
    this.path = init.path;
    this.value = init.value;
    this.expected = init.expected;
    this.fix = init.fix;
    this.level = init.level ?? 'error';
  }

  override toString(): string {
    return `[${this.code}] ${this.path}: ${this.fix}`;
  }

  /**
   * Canonical JSON shape for `validate --json` and the public API.
   *
   * Order is stable for byte-comparable output.
   */
  toJSON(): SpecErrorJSON {
    return {
      code: this.code,
      level: this.level,
      path: this.path,
      value: this.value,
      expected: this.expected,
      fix: this.fix,
    };
  }
}

/**
 * JSON shape of a serialized SpecError. Stable, public API.
 */
export interface SpecErrorJSON {
  code: SpecErrorCode;
  level: SpecErrorLevel;
  path: JsonPointer;
  value: unknown;
  expected: string;
  fix: string;
}

/**
 * Compute Levenshtein distance between two short strings.
 * Used by `unknown_field` to suggest the closest known key.
 */
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  const prev: number[] = new Array(b.length + 1);
  const curr: number[] = new Array(b.length + 1);

  for (let j = 0; j <= b.length; j++) prev[j] = j;

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(
        (curr[j - 1] ?? 0) + 1,
        (prev[j] ?? 0) + 1,
        (prev[j - 1] ?? 0) + cost,
      );
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j] ?? 0;
  }
  return prev[b.length] ?? 0;
}

/**
 * Build a JSON Pointer from a list of path segments.
 * Numeric segments are NOT escaped (they're common in `/layers/0/...`).
 */
export function jsonPointer(segments: ReadonlyArray<string | number>): JsonPointer {
  if (segments.length === 0) return '';
  return (
    '/' +
    segments
      .map((s) => String(s).replace(/~/g, '~0').replace(/\//g, '~1'))
      .join('/')
  );
}

/**
 * Validate the format of a JSON Pointer. Returns true iff structurally valid.
 */
export function isValidJsonPointer(p: string): boolean {
  if (p === '') return true;
  if (!p.startsWith('/')) return false;
  // RFC 6901: only `~0` (~) and `~1` (/) are valid escapes; otherwise chars are unreserved.
  return /^(\/(([^/~])|(~[01]))*)*$/.test(p);
}
