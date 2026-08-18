import { describe, it, expect } from 'vitest';
import {
  validateTransformEntry,
  validateTransforms,
  serializeTransformEntry,
  serializeTransforms,
  TRANSFORM_FUNCTIONS,
  LENGTH_FUNCTIONS,
  ANGLE_FUNCTIONS,
  NUMBER_FUNCTIONS,
} from '../src/transform.js';
import { SpecError } from '../src/errors.js';

describe('validateTransformEntry', () => {
  it('accepts translateX with px', () => {
    const e = validateTransformEntry({ translateX: 20, unit: 'px' }, '/transform/0');
    expect(e).toEqual({ translateX: 20, unit: 'px' });
  });

  it('accepts translateY with %', () => {
    const e = validateTransformEntry({ translateY: 50, unit: '%' }, '/transform/0');
    expect(e).toEqual({ translateY: 50, unit: '%' });
  });

  it('accepts rotate with deg', () => {
    const e = validateTransformEntry({ rotate: 12, unit: 'deg' }, '/transform/0');
    expect(e).toEqual({ rotate: 12, unit: 'deg' });
  });

  it('accepts scale (unitless)', () => {
    const e = validateTransformEntry({ scale: 1.05 }, '/transform/0');
    expect(e).toEqual({ scale: 1.05 });
  });

  it('accepts skewX with rad', () => {
    const e = validateTransformEntry({ skewX: 0.5, unit: 'rad' }, '/transform/0');
    expect(e).toEqual({ skewX: 0.5, unit: 'rad' });
  });

  it('accepts translate3d with px', () => {
    const e = validateTransformEntry(
      { translate3d: [10, 20, 30], unit: 'px' },
      '/transform/0',
    );
    expect(e).toEqual({ translate3d: [10, 20, 30], unit: 'px' });
  });

  it('accepts rotateZ with turn', () => {
    const e = validateTransformEntry({ rotateZ: 0.5, unit: 'turn' }, '/transform/0');
    expect(e).toEqual({ rotateZ: 0.5, unit: 'turn' });
  });

  it('rejects non-object', () => {
    expect(() => validateTransformEntry('foo', '/transform/0')).toThrow(SpecError);
    expect(() => validateTransformEntry(null, '/transform/0')).toThrow(SpecError);
    expect(() => validateTransformEntry([1, 2], '/transform/0')).toThrow(SpecError);
  });

  it('rejects multiple keys', () => {
    expect(() =>
      validateTransformEntry({ translateX: 10, translateY: 20, unit: 'px' }, '/t/0'),
    ).toThrow(/exactly one function/);
  });

  it('rejects unknown function', () => {
    expect(() => validateTransformEntry({ matrix: 1 }, '/t/0')).toThrow(/not allowed/);
    expect(() => validateTransformEntry({ calc: '1+1' }, '/t/0')).toThrow(/not allowed/);
    expect(() => validateTransformEntry({ url: 'x' }, '/t/0')).toThrow(/not allowed/);
  });

  it('rejects scale with unit', () => {
    expect(() => validateTransformEntry({ scale: 1.05, unit: 'px' }, '/t/0')).toThrow();
  });

  it('rejects rotate without unit', () => {
    expect(() => validateTransformEntry({ rotate: 12 }, '/t/0')).toThrow(/unit/);
  });

  it('rejects invalid length unit', () => {
    expect(() => validateTransformEntry({ translateX: 10, unit: 'em' }, '/t/0')).toThrow();
    expect(() => validateTransformEntry({ translateX: 10, unit: 'vw' }, '/t/0')).toThrow();
  });

  it('rejects invalid angle unit', () => {
    expect(() => validateTransformEntry({ rotate: 12, unit: 'px' }, '/t/0')).toThrow();
  });

  it('rejects NaN/Infinity', () => {
    expect(() => validateTransformEntry({ scale: NaN }, '/t/0')).toThrow();
    expect(() => validateTransformEntry({ scale: Infinity }, '/t/0')).toThrow();
  });

  it('rejects translate3d wrong arity', () => {
    expect(() => validateTransformEntry({ translate3d: [1, 2], unit: 'px' }, '/t/0')).toThrow();
    expect(() => validateTransformEntry({ translate3d: [1, 2, 3, 4], unit: 'px' }, '/t/0')).toThrow();
  });

  it('rejects translate3d non-numeric', () => {
    expect(() =>
      validateTransformEntry({ translate3d: [1, 'x', 3], unit: 'px' }, '/t/0'),
    ).toThrow();
  });
});

describe('validateTransforms', () => {
  it('returns empty for undefined', () => {
    expect(validateTransforms(undefined, '/transform')).toEqual([]);
  });

  it('rejects non-array', () => {
    expect(() => validateTransforms('not array', '/transform')).toThrow(/array/);
  });

  it('validates each entry', () => {
    const result = validateTransforms(
      [
        { translateX: 20, unit: 'px' },
        { rotate: 12, unit: 'deg' },
      ],
      '/transform',
    );
    expect(result).toHaveLength(2);
  });

  it('reports correct path on second entry failure', () => {
    try {
      validateTransforms([{ translateX: 20, unit: 'px' }, 'bad'], '/transform');
      expect.fail('should have thrown');
    } catch (e) {
      expect((e as SpecError).path).toBe('/transform/1');
    }
  });
});

describe('serializeTransformEntry', () => {
  it('serializes translateX with px', () => {
    expect(serializeTransformEntry({ translateX: 20, unit: 'px' })).toBe('translateX(20px)');
  });

  it('serializes translateY with %', () => {
    expect(serializeTransformEntry({ translateY: 50, unit: '%' })).toBe('translateY(50%)');
  });

  it('serializes rotate', () => {
    expect(serializeTransformEntry({ rotate: 12, unit: 'deg' })).toBe('rotate(12deg)');
  });

  it('serializes scale (unitless)', () => {
    expect(serializeTransformEntry({ scale: 1.05 })).toBe('scale(1.05)');
  });

  it('serializes translate3d', () => {
    expect(
      serializeTransformEntry({ translate3d: [10, 20, 30], unit: 'px' }),
    ).toBe('translate3d(10px, 20px, 30px)');
  });
});

describe('serializeTransforms', () => {
  it('returns empty for empty array', () => {
    expect(serializeTransforms([])).toBe('');
  });

  it('joins multiple entries with space', () => {
    expect(
      serializeTransforms([
        { translateX: 20, unit: 'px' },
        { rotate: 12, unit: 'deg' },
        { scale: 1.05 },
      ]),
    ).toBe('translateX(20px) rotate(12deg) scale(1.05)');
  });
});

describe('constants', () => {
  it('TRANSFORM_FUNCTIONS contains all expected', () => {
    expect(TRANSFORM_FUNCTIONS).toContain('translate');
    expect(TRANSFORM_FUNCTIONS).toContain('scale');
    expect(TRANSFORM_FUNCTIONS).toContain('rotate');
    expect(TRANSFORM_FUNCTIONS).not.toContain('matrix');
  });

  it('LENGTH/ANGLE/NUMBER function sets are disjoint', () => {
    for (const fn of LENGTH_FUNCTIONS) {
      expect(ANGLE_FUNCTIONS.has(fn)).toBe(false);
      expect(NUMBER_FUNCTIONS.has(fn)).toBe(false);
    }
  });
});
