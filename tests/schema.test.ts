import { describe, expect, it } from 'vitest';
import { buildSchema, buildSchemaMarkdown } from '../src/schema.js';

describe('buildSchema', () => {
  it('returns draft 2020-12 schema', () => {
    const s = buildSchema();
    expect(s.$schema).toBe('https://json-schema.org/draft/2020-12/schema');
    expect(s.type).toBe('object');
    expect(s.additionalProperties).toBe(false);
  });

  it('requires layers', () => {
    const s = buildSchema();
    expect(s.required).toContain('layers');
  });
});

describe('buildSchema', () => {
  it('has $defs for layer, transform, fragment, grid', () => {
    const s = buildSchema() as unknown as { $defs?: Record<string, unknown> };
    expect(s.$defs).toBeDefined();
    expect(Object.keys(s.$defs ?? {})).toEqual(
      expect.arrayContaining(['layer', 'transform', 'fragment', 'grid']),
    );
  });

  it('layer is oneOf over 7 types', () => {
    const s = buildSchema() as unknown as { $defs?: { layer?: { oneOf?: unknown[] } } };
    expect(s.$defs?.layer?.oneOf).toHaveLength(7);
  });

  it('transform is oneOf over allowed functions', () => {
    const s = buildSchema() as unknown as {
      $defs?: { transform?: { items?: { oneOf?: unknown[] } } };
    };
    expect(s.$defs?.transform?.items?.oneOf).toHaveLength(14); // 14 transform functions
  });

  it('all layer types have additionalProperties:false', () => {
    const s = buildSchema() as unknown as {
      $defs?: { layer?: { oneOf?: Array<{ additionalProperties?: boolean }> } };
    };
    for (const def of s.$defs?.layer?.oneOf ?? []) {
      expect(def.additionalProperties).toBe(false);
    }
  });

  it('box_shadow is described', () => {
    const s = buildSchema() as unknown as {
      $defs?: {
        layer?: { oneOf?: Array<{ properties?: Record<string, { description?: string }> }> };
      };
    };
    const box = (s.$defs?.layer?.oneOf ?? []).find((d) => d.properties?.box_shadow);
    expect(box?.properties?.box_shadow?.description).toContain('box-shadow');
  });
});

describe('buildSchemaMarkdown', () => {
  it('produces a markdown table', () => {
    const md = buildSchemaMarkdown();
    expect(md).toContain('# agentloupe v0.1');
    expect(md).toContain('| field | type | required |');
    expect(md).toContain('| layers |');
    expect(md).toContain('| box |');
    expect(md).toContain('| heading |');
  });

  it('mentions all 7 layer types', () => {
    const md = buildSchemaMarkdown();
    for (const t of ['box', 'heading', 'paragraph', 'link', 'image', 'input', 'list']) {
      expect(md).toContain(`| ${t} |`);
    }
  });

  it('lists all transform functions', () => {
    const md = buildSchemaMarkdown();
    for (const fn of [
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
    ]) {
      expect(md).toContain(`\`${fn}\``);
    }
  });
});
