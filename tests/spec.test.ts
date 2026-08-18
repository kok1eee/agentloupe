import { describe, expect, it } from 'vitest';
import { SpecError } from '../src/errors.js';
import { detectFormat, loadSpec, parseInput, validateSpec } from '../src/spec.js';

describe('detectFormat', () => {
  it('detects JSON', () => {
    expect(detectFormat('{"layers": []}')).toBe('json');
    expect(detectFormat('  [1, 2, 3]')).toBe('json');
  });
  it('detects YAML', () => {
    expect(detectFormat('layers: []')).toBe('yaml');
    expect(detectFormat('- foo\n- bar')).toBe('yaml');
  });
});

describe('loadSpec — canonical example', () => {
  const canonical = `
layers:
  - type: box
    grid: { cols: 12, col: 1, span: 4, gap: 16 }
    pad: 24
    radius: 12
    background: "#ffffff"
    box_shadow: 0px 8px 24px 0px rgba(0, 0, 0, 0.08)

  - type: box
    grid: { cols: 12, col: 5, span: 8 }
    pad: 24
    children:
      - type: heading
        text: "Built for the front-end engineer agent."
        size: 32
        weight: 700
      - type: paragraph
        text: "Iterate with natural language."
        size: 18
      - type: link
        text: "Try it"
        href: "/start"
        variant: inline
`;

  it('parses canonical example with zero errors', () => {
    const { spec, errors } = loadSpec(canonical);
    expect(errors).toEqual([]);
    expect(spec.layers).toHaveLength(2);
    expect(spec.layers[0]?.type).toBe('box');
    expect(spec.layers[1]?.type).toBe('box');
    const container = spec.layers[1];
    if (container?.type === 'box') {
      expect(container.children).toHaveLength(3);
    }
  });

  it('works as JSON too', () => {
    const json = JSON.stringify({
      layers: [
        { type: 'heading', text: 'hello' },
        { type: 'paragraph', text: 'world' },
      ],
    });
    const { spec, errors } = loadSpec(json);
    expect(errors).toEqual([]);
    expect(spec.layers).toHaveLength(2);
  });
});

describe('validateSpec — error collection', () => {
  it('collects multiple errors in one pass', () => {
    const input = {
      layers: [
        { type: 'box', unknown_field: 'x', another_unknown: 1 },
        { type: 'box', background: 'red' }, // invalid color
        { type: 'link', text: 'x', href: 'javascript:alert(1)' },
      ],
      view: { label: 'mobile' }, // forbidden in v0.1
    };
    const { errors } = validateSpec(input);
    expect(errors.length).toBeGreaterThanOrEqual(4);
    expect(errors.some((e) => e.code === 'unknown_field')).toBe(true);
    expect(errors.some((e) => e.code === 'invalid_color')).toBe(true);
    expect(errors.some((e) => e.code === 'invalid_url_scheme')).toBe(true);
    expect(errors.some((e) => e.code === 'forbidden_field')).toBe(true);
  });

  it('orders errors deterministically (path then code)', () => {
    const input = {
      layers: [
        { type: 'box', zzz: 1 },
        { type: 'box', aaa: 1 },
      ],
    };
    const { errors } = validateSpec(input);
    const paths = errors.map((e) => e.path);
    expect(paths[0]).toBe('/layers/0');
    expect(paths[1]).toBe('/layers/1');
  });
});

describe('validateSpec — forbidden fields', () => {
  it('rejects view (v0.1 dropped)', () => {
    const { errors } = validateSpec({ view: { label: 'mobile' }, layers: [] });
    expect(errors.some((e) => e.code === 'forbidden_field')).toBe(true);
  });

  it('rejects text type', () => {
    const { errors } = validateSpec({ layers: [{ type: 'text', text: 'x' }] });
    expect(errors.some((e) => e.code === 'unknown_field')).toBe(true);
  });

  it('rejects card type', () => {
    const { errors } = validateSpec({ layers: [{ type: 'card', content: 'x' }] });
    expect(errors.some((e) => e.code === 'unknown_field')).toBe(true);
  });

  it('rejects bg field', () => {
    const { errors } = validateSpec({
      layers: [{ type: 'box', bg: '#fff' }],
    });
    expect(errors.some((e) => e.code === 'unknown_field')).toBe(true);
  });
});

describe('validateSpec — unknown field suggestions', () => {
  it('renames typo bakground to background', () => {
    const { errors } = validateSpec({
      layers: [{ type: 'box', bakground: '#fff' }],
    });
    const e = errors.find((e) => e.code === 'unknown_field');
    expect(e?.fix).toContain('background');
  });

  it('renames boxshadow to box_shadow', () => {
    const { errors } = validateSpec({
      layers: [{ type: 'box', boxshadow: '0px 0px 4px #000' }],
    });
    const e = errors.find((e) => e.code === 'unknown_field');
    expect(e?.fix).toContain('box_shadow');
  });

  it('suggests remove for far-from-known keys', () => {
    const { errors } = validateSpec({
      layers: [{ type: 'box', supercalifragilistic: 1 }],
    });
    const e = errors.find((e) => e.code === 'unknown_field');
    expect(e?.fix).toMatch(/Remove unknown/);
  });
});

describe('validateSpec — value validation', () => {
  it('rejects box_shadow without units', () => {
    const { errors } = validateSpec({
      layers: [{ type: 'box', box_shadow: '0 8 24 0 rgba(0,0,0,0.08)' }],
    });
    expect(errors.some((e) => e.code === 'invalid_box_shadow')).toBe(true);
  });

  it('rejects invalid transform', () => {
    const { errors } = validateSpec({
      layers: [{ type: 'box', transform: [{ matrix: 1 }] }],
    });
    expect(errors.some((e) => e.code === 'invalid_transform')).toBe(true);
  });

  it('rejects javascript: href', () => {
    const { errors } = validateSpec({
      layers: [{ type: 'link', text: 'x', href: 'javascript:alert(1)' }],
    });
    expect(errors.some((e) => e.code === 'invalid_url_scheme')).toBe(true);
  });

  it('rejects javascript: src', () => {
    const { errors } = validateSpec({
      layers: [{ type: 'image', src: 'javascript:alert(1)', alt: 'x' }],
    });
    expect(errors.some((e) => e.code === 'invalid_url_scheme')).toBe(true);
  });

  it('rejects invalid grid (col 0)', () => {
    const { errors } = validateSpec({
      layers: [{ type: 'box', grid: { col: 0, span: 1 } }],
    });
    expect(errors.some((e) => e.code === 'invalid_grid')).toBe(true);
  });

  it('rejects invalid enum on variant', () => {
    const { errors } = validateSpec({
      layers: [{ type: 'link', text: 'x', href: '/x', variant: 'fancy' }],
    });
    expect(errors.some((e) => e.code === 'invalid_enum_value')).toBe(true);
  });

  it('rejects missing required text on heading', () => {
    const { errors } = validateSpec({
      layers: [{ type: 'heading' }],
    });
    expect(errors.some((e) => e.code === 'missing_required_field')).toBe(true);
  });

  it('rejects missing required text on link', () => {
    const { errors } = validateSpec({
      layers: [{ type: 'link', href: '/x' }],
    });
    expect(errors.some((e) => e.code === 'missing_required_field')).toBe(true);
  });

  it('rejects missing required href on link', () => {
    const { errors } = validateSpec({
      layers: [{ type: 'link', text: 'x' }],
    });
    expect(errors.some((e) => e.code === 'missing_required_field')).toBe(true);
  });

  it('rejects missing required src/alt on image', () => {
    const { errors } = validateSpec({
      layers: [{ type: 'image' }],
    });
    const missing = errors.filter((e) => e.code === 'missing_required_field');
    expect(missing.length).toBeGreaterThanOrEqual(2);
  });
});

describe('validateSpec — children recursion', () => {
  it('validates nested children', () => {
    const { errors } = validateSpec({
      layers: [
        {
          type: 'box',
          children: [
            { type: 'heading', text: 'valid' },
            { type: 'paragraph', tex: 'typo' }, // unknown_field
          ],
        },
      ],
    });
    expect(errors.some((e) => e.code === 'unknown_field' && e.path.includes('children'))).toBe(
      true,
    );
  });
});

describe('parseInput', () => {
  it('parses JSON', () => {
    expect(parseInput('{"layers": []}')).toEqual({ layers: [] });
  });
  it('parses YAML', () => {
    expect(parseInput('layers:\n  - foo')).toEqual({ layers: ['foo'] });
  });
  it('throws SpecError on bad JSON', () => {
    expect(() => parseInput('{ not valid')).toThrow(SpecError);
  });
  it('throws SpecError on bad YAML', () => {
    expect(() => parseInput('foo:\n  - bar\n bad: indent')).toThrow(SpecError);
  });
});
