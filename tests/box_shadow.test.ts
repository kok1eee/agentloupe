import { describe, expect, it } from 'vitest';
import {
  BOX_SHADOW_RE,
  COLOR_RE,
  isValidBoxShadow,
  parseBoxShadow,
  parseColor,
} from '../src/box_shadow.js';
import { SpecError } from '../src/errors.js';

describe('BOX_SHADOW_RE', () => {
  it('accepts canonical example', () => {
    expect(BOX_SHADOW_RE.test('0px 8px 24px 0px rgba(0, 0, 0, 0.08)')).toBe(true);
  });

  it('accepts 3-arg form (no spread)', () => {
    expect(BOX_SHADOW_RE.test('0px 8px 24px rgba(0, 0, 0, 0.08)')).toBe(true);
  });

  it('accepts negative offsets', () => {
    expect(BOX_SHADOW_RE.test('-2px -4px 8px #000000')).toBe(true);
  });

  it('accepts decimal offsets', () => {
    expect(BOX_SHADOW_RE.test('0.5px 1.5px 2.5px 0.5px #ff0000')).toBe(true);
  });

  it('accepts hex colors', () => {
    expect(BOX_SHADOW_RE.test('0px 0px 4px #000')).toBe(true);
    expect(BOX_SHADOW_RE.test('0px 0px 4px #000000')).toBe(true);
    expect(BOX_SHADOW_RE.test('0px 0px 4px #00000080')).toBe(true);
  });

  it('accepts rgb without alpha', () => {
    expect(BOX_SHADOW_RE.test('0px 0px 4px rgb(255, 255, 255)')).toBe(true);
  });

  it('rejects missing units', () => {
    expect(BOX_SHADOW_RE.test('0 8 24 0 rgba(0, 0, 0, 0.08)')).toBe(false);
  });

  it('rejects inset', () => {
    expect(BOX_SHADOW_RE.test('inset 0px 0px 4px #000')).toBe(false);
  });

  it('rejects var()', () => {
    expect(BOX_SHADOW_RE.test('0px 0px 4px var(--shadow)')).toBe(false);
  });

  it('rejects currentColor', () => {
    expect(BOX_SHADOW_RE.test('0px 0px 4px currentColor')).toBe(false);
  });

  it('rejects multi-shadow', () => {
    expect(BOX_SHADOW_RE.test('0px 0px 4px #000, 0px 0px 8px #fff')).toBe(false);
  });

  it('rejects hsl', () => {
    expect(BOX_SHADOW_RE.test('0px 0px 4px hsl(0, 0%, 0%)')).toBe(false);
  });

  it('rejects empty string', () => {
    expect(BOX_SHADOW_RE.test('')).toBe(false);
  });

  it('rejects non-numeric offsets', () => {
    expect(BOX_SHADOW_RE.test('abc 8px 24px 0px #000')).toBe(false);
  });
});

describe('COLOR_RE', () => {
  it('accepts hex 3/4/6/8', () => {
    expect(COLOR_RE.test('#000')).toBe(true);
    expect(COLOR_RE.test('#0000')).toBe(true);
    expect(COLOR_RE.test('#000000')).toBe(true);
    expect(COLOR_RE.test('#00000080')).toBe(true);
  });

  it('accepts rgb/rgba', () => {
    expect(COLOR_RE.test('rgb(255, 255, 255)')).toBe(true);
    expect(COLOR_RE.test('rgba(0, 0, 0, 0.08)')).toBe(true);
  });

  it('rejects named colors', () => {
    expect(COLOR_RE.test('red')).toBe(false);
    expect(COLOR_RE.test('transparent')).toBe(false);
  });

  it('rejects hsl', () => {
    expect(COLOR_RE.test('hsl(0, 0%, 0%)')).toBe(false);
  });

  it('rejects CSS Color 4 slash', () => {
    expect(COLOR_RE.test('rgb(255 255 255 / 0.5)')).toBe(false);
  });
});

describe('parseBoxShadow', () => {
  it('parses canonical example', () => {
    const p = parseBoxShadow('0px 8px 24px 0px rgba(0, 0, 0, 0.08)');
    expect(p).toEqual({
      offsetX: 0,
      offsetY: 8,
      blur: 24,
      spread: 0,
      color: 'rgba(0, 0, 0, 0.08)',
    });
  });

  it('omits spread when not present', () => {
    const p = parseBoxShadow('0px 8px 24px rgba(0, 0, 0, 0.08)');
    expect(p.spread).toBeUndefined();
  });

  it('throws SpecError on non-string', () => {
    expect(() => parseBoxShadow(42)).toThrow(SpecError);
  });

  it('throws SpecError on invalid format', () => {
    try {
      parseBoxShadow('0 8 24 0 rgba(0,0,0,0.08)');
      expect.fail('should have thrown');
    } catch (e) {
      expect(e).toBeInstanceOf(SpecError);
      expect((e as SpecError).code).toBe('invalid_box_shadow');
    }
  });
});

describe('parseColor', () => {
  it('returns the same string on valid input', () => {
    expect(parseColor('#000')).toBe('#000');
    expect(parseColor('rgba(0, 0, 0, 0.08)')).toBe('rgba(0, 0, 0, 0.08)');
  });

  it('throws SpecError on invalid color', () => {
    expect(() => parseColor('red')).toThrow(SpecError);
    expect(() => parseColor('hsl(0, 0%, 0%)')).toThrow(SpecError);
  });

  it('throws SpecError on non-string', () => {
    expect(() => parseColor(123)).toThrow(SpecError);
  });
});

describe('isValidBoxShadow', () => {
  it('returns true for valid', () => {
    expect(isValidBoxShadow('0px 8px 24px 0px #000')).toBe(true);
  });
  it('returns false for invalid', () => {
    expect(isValidBoxShadow('0 8 24 0 #000')).toBe(false);
    expect(isValidBoxShadow(42)).toBe(false);
  });
});
