import { describe, it, expect } from 'vitest';
import {
  SpecError,
  levenshtein,
  jsonPointer,
  isValidJsonPointer,
  type SpecErrorJSON,
} from '../src/errors.js';

describe('SpecError', () => {
  it('serializes toJSON with stable key order', () => {
    const e = new SpecError({
      code: 'unknown_field',
      path: '/layers/0/foo',
      value: 'bar',
      expected: 'one of known keys',
      fix: 'Remove unknown field "foo".',
    });
    const json = e.toJSON();
    expect(Object.keys(json)).toEqual([
      'code',
      'level',
      'path',
      'value',
      'expected',
      'fix',
    ]);
    expect(json.code).toBe('unknown_field');
    expect(json.level).toBe('error');
  });

  it('toString is human-readable', () => {
    const e = new SpecError({
      code: 'invalid_box_shadow',
      path: '/layers/0',
      value: '0 8 24 0 rgba(0,0,0,0.08)',
      expected: '<x>px <y>px <blur>px [<spread>px] <color>',
      fix: 'Add units: "0px 8px 24px 0px rgba(0, 0, 0, 0.08)".',
    });
    expect(e.toString()).toBe('[invalid_box_shadow] /layers/0: Add units: "0px 8px 24px 0px rgba(0, 0, 0, 0.08)".');
  });

  it('level defaults to error', () => {
    const e = new SpecError({
      code: 'unknown_field',
      path: '',
      value: 0,
      expected: 'string',
      fix: 'remove',
    });
    expect(e.level).toBe('error');
  });

  it('level can be overridden', () => {
    const e = new SpecError({
      code: 'unknown_field',
      path: '',
      value: 0,
      expected: 'string',
      fix: 'remove',
      level: 'warning',
    });
    expect(e.toJSON().level).toBe('warning');
  });
});

describe('levenshtein', () => {
  it('returns 0 for identical strings', () => {
    expect(levenshtein('hello', 'hello')).toBe(0);
  });
  it('returns length for empty vs non-empty', () => {
    expect(levenshtein('', 'abc')).toBe(3);
    expect(levenshtein('abc', '')).toBe(3);
  });
  it('counts single substitution', () => {
    expect(levenshtein('cat', 'bat')).toBe(1);
  });
  it('counts insertions and deletions', () => {
    expect(levenshtein('kitten', 'sitting')).toBe(3);
  });
  it('handles typical spec key typos', () => {
    expect(levenshtein('background', 'bakground')).toBe(1);
    expect(levenshtein('box_shadow', 'boxshadow')).toBe(1);
    expect(levenshtein('radius', 'raduis')).toBe(2);
  });
});

describe('jsonPointer', () => {
  it('returns empty for no segments', () => {
    expect(jsonPointer([])).toBe('');
  });
  it('joins with leading slash', () => {
    expect(jsonPointer(['layers', 0])).toBe('/layers/0');
  });
  it('escapes ~ and / per RFC 6901', () => {
    expect(jsonPointer(['a~b', 'c/d'])).toBe('/a~0b/c~1d');
  });
  it('does not escape numeric segments', () => {
    expect(jsonPointer(['layers', 3, 'text'])).toBe('/layers/3/text');
  });
});

describe('isValidJsonPointer', () => {
  it('accepts empty string', () => {
    expect(isValidJsonPointer('')).toBe(true);
  });
  it('accepts well-formed pointers', () => {
    expect(isValidJsonPointer('/layers/0')).toBe(true);
    expect(isValidJsonPointer('/a~0b/c~1d')).toBe(true);
  });
  it('rejects non-leading-slash', () => {
    expect(isValidJsonPointer('layers/0')).toBe(false);
  });
  it('rejects invalid tilde escapes', () => {
    expect(isValidJsonPointer('/a~2b')).toBe(false);
  });
});
