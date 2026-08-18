import { describe, it, expect } from 'vitest';
import { cardPreset, getPreset, PRESETS } from '../src/presets.js';

describe('cardPreset', () => {
  it('has 2 layers', () => {
    expect(cardPreset.layers).toHaveLength(2);
  });

  it('first layer is a box with shadow', () => {
    const first = cardPreset.layers[0];
    expect(first?.type).toBe('box');
    if (first?.type === 'box') {
      expect(first.box_shadow).toBe('0px 8px 24px 0px rgba(0, 0, 0, 0.08)');
      expect(first.background).toBe('#ffffff');
    }
  });

  it('second layer has 3 children', () => {
    const second = cardPreset.layers[1];
    expect(second?.type).toBe('box');
    if (second?.type === 'box') {
      expect(second.children).toHaveLength(3);
    }
  });
});

describe('getPreset', () => {
  it('returns card preset', () => {
    const p = getPreset('card');
    expect(p).not.toBeNull();
    expect(p).toEqual(cardPreset);
  });
  it('returns null for unknown preset', () => {
    expect(getPreset('hero')).toBeNull();
  });
});

describe('PRESETS', () => {
  it('contains only card in v0.1', () => {
    expect(PRESETS).toEqual(['card']);
  });
});
