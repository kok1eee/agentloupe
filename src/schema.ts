/**
 * JSON Schema output for the spec — design v0.4 §3.0 (LLM contract).
 *
 * The schema is the canonical LLM-facing contract. It validates JSON input
 * from agents and from the JSON Side of the YAML/JSON support.
 *
 * Manual construction (not derived from types.ts) because:
 *   - We want explicit `oneOf` for transform functions (allowlist)
 *   - We want `additionalProperties: false` at every level
 *   - We want rich descriptions for LLM agents
 */

import type { Spec } from './types.js';

/**
 * JSON Schema draft 2020-12 representation of the Spec.
 */
export interface SpecSchema {
  $schema: 'https://json-schema.org/draft/2020-12/schema';
  $id: string;
  title: string;
  description: string;
  type: 'object';
  additionalProperties: false;
  properties: Record<string, SchemaNode>;
  required: string[];
  $defs: Record<string, SchemaNode>;
}

interface SchemaNode {
  type?: string;
  description?: string;
  enum?: unknown[];
  const?: unknown;
  default?: unknown;
  items?: SchemaNode;
  properties?: Record<string, SchemaNode>;
  required?: string[];
  additionalProperties?: boolean | SchemaNode;
  oneOf?: SchemaNode[];
  anyOf?: SchemaNode[];
  pattern?: string;
  minimum?: number;
  maximum?: number;
  minLength?: number;
  maxLength?: number;
  minItems?: number;
  maxItems?: number;
  $ref?: string;
}

const COLOR_DESCRIPTION =
  'Color: #RGB / #RGBA / #RRGGBB / #RRGGBBAA / rgb(r,g,b) / rgba(r,g,b,a). No named colors, no hsl(), no var(--).';

const BOX_SHADOW_DESCRIPTION =
  'CSS box-shadow: "<offset-x>px <offset-y>px <blur>px [<spread>px] <color>". Examples: "0px 8px 24px 0px rgba(0, 0, 0, 0.08)" or "0px 0px 4px #000".';

const URL_DESCRIPTION =
  'URL: http:, https:, mailto:, tel:, or absolute path (/foo, ./foo, ../foo). Rejects javascript:, data:, vbscript:.';

const TRANSFORM_FUNCTIONS = [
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
];

const LENGTH_UNITS = ['px', '%'];
const ANGLE_UNITS = ['deg', 'rad', 'turn'];

/**
 * Build the full JSON Schema for the Spec (with $defs).
 *
 * This is the single canonical builder. Returns a self-contained object that
 * resolves all `$ref` references via `$defs`.
 */
export function buildSchema(): SpecSchema {
  return buildSchemaInternal();
}

function buildSchemaInternal(): SpecSchema {
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: 'https://github.com/kok1eee/agentloupe/spec.schema.json',
    title: 'agentloupe spec',
    description: 'agentloupe v0.1 spec. LLM contract.',
    type: 'object',
    additionalProperties: false,
    properties: {
      layers: { type: 'array', items: { $ref: '#/$defs/layer' } },
    },
    required: ['layers'],
    $defs: {
      layer: layerDef(),
      transform: transformDef(),
      fragment: fragmentDef(),
      grid: gridDef(),
    },
  };
}

function layerDef(): SchemaNode {
  return {
    oneOf: [
      boxLayerDef(),
      headingLayerDef(),
      paragraphLayerDef(),
      linkLayerDef(),
      imageLayerDef(),
      inputLayerDef(),
      listLayerDef(),
    ],
  };
}

function baseLayerFields(_type: string, _extra: Record<string, SchemaNode> = {}): SchemaNode {
  // Reserved for potential future shared layer-shape builder; currently
  // individual layer definitions are written explicitly for clarity.
  return {
    type: 'object',
    additionalProperties: false,
    properties: { type: { type: 'string' } },
    required: [],
  };
}
void baseLayerFields;

function boxLayerDef(): SchemaNode {
  return {
    type: 'object',
    additionalProperties: false,
    properties: {
      type: { const: 'box' },
      id: { type: 'string' },
      grid: { $ref: '#/$defs/grid' },
      background: { type: 'string', description: COLOR_DESCRIPTION },
      radius: { type: 'number', minimum: 0, description: 'Border radius in px.' },
      box_shadow: { type: 'string', description: BOX_SHADOW_DESCRIPTION },
      pad: { type: 'number', minimum: 0, description: 'Inner padding in px.' },
      gap: { type: 'number', minimum: 0, description: 'gap between children, in px.' },
      transform: { $ref: '#/$defs/transform' },
      fragments: { type: 'array', items: { $ref: '#/$defs/fragment' } },
      children: { type: 'array', items: { $ref: '#/$defs/layer' } },
    },
    required: ['type'],
  };
}

function headingLayerDef(): SchemaNode {
  return {
    type: 'object',
    additionalProperties: false,
    properties: {
      type: { const: 'heading' },
      id: { type: 'string' },
      grid: { $ref: '#/$defs/grid' },
      text: { type: 'string' },
      size: { type: 'number', minimum: 1 },
      weight: { type: 'number', description: 'CSS font-weight (100-900).' },
      color: { type: 'string', description: COLOR_DESCRIPTION },
      align: { enum: ['left', 'center', 'right'] },
      transform: { $ref: '#/$defs/transform' },
    },
    required: ['type', 'text'],
  };
}

function paragraphLayerDef(): SchemaNode {
  return {
    type: 'object',
    additionalProperties: false,
    properties: {
      type: { const: 'paragraph' },
      id: { type: 'string' },
      grid: { $ref: '#/$defs/grid' },
      text: { type: 'string' },
      size: { type: 'number', minimum: 1 },
      color: { type: 'string', description: COLOR_DESCRIPTION },
      align: { enum: ['left', 'center', 'right'] },
      transform: { $ref: '#/$defs/transform' },
      fragments: { type: 'array', items: { $ref: '#/$defs/fragment' } },
    },
    required: ['type', 'text'],
  };
}

function linkLayerDef(): SchemaNode {
  return {
    type: 'object',
    additionalProperties: false,
    properties: {
      type: { const: 'link' },
      id: { type: 'string' },
      grid: { $ref: '#/$defs/grid' },
      text: { type: 'string' },
      href: { type: 'string', description: URL_DESCRIPTION },
      variant: { enum: ['inline', 'button'] },
      target: { enum: ['_self', '_blank'] },
      transform: { $ref: '#/$defs/transform' },
    },
    required: ['type', 'text', 'href'],
  };
}

function imageLayerDef(): SchemaNode {
  return {
    type: 'object',
    additionalProperties: false,
    properties: {
      type: { const: 'image' },
      id: { type: 'string' },
      grid: { $ref: '#/$defs/grid' },
      src: { type: 'string', description: URL_DESCRIPTION },
      alt: { type: 'string' },
      width: { type: 'number', minimum: 1 },
      height: { type: 'number', minimum: 1 },
      object_fit: { enum: ['cover', 'contain', 'fill', 'none', 'scale-down'] },
      transform: { $ref: '#/$defs/transform' },
    },
    required: ['type', 'src', 'alt'],
  };
}

function inputLayerDef(): SchemaNode {
  return {
    type: 'object',
    additionalProperties: false,
    properties: {
      type: { const: 'input' },
      id: { type: 'string' },
      grid: { $ref: '#/$defs/grid' },
      input_type: { enum: ['text', 'email', 'password'], default: 'text' },
      placeholder: { type: 'string' },
      name: { type: 'string' },
      transform: { $ref: '#/$defs/transform' },
    },
    required: ['type'],
  };
}

function listLayerDef(): SchemaNode {
  return {
    type: 'object',
    additionalProperties: false,
    properties: {
      type: { const: 'list' },
      id: { type: 'string' },
      grid: { $ref: '#/$defs/grid' },
      variant: { enum: ['ul', 'ol'], default: 'ul' },
      items: {
        type: 'array',
        default: [],
        items: {
          type: 'object',
          additionalProperties: false,
          properties: { text: { type: 'string' } },
          required: ['text'],
        },
      },
      transform: { $ref: '#/$defs/transform' },
    },
    required: ['type'],
  };
}

function gridDef(): SchemaNode {
  return {
    type: 'object',
    additionalProperties: false,
    properties: {
      cols: { type: 'number', minimum: 1, description: 'Total columns. Default 12.' },
      col: { type: 'number', minimum: 1, description: '1-indexed starting column.' },
      span: { type: 'number', minimum: 1, description: 'Number of columns to span.' },
      gap: { type: 'number', minimum: 0, description: 'Inter-cell gap in px. Default 0.' },
    },
    required: ['col', 'span'],
  };
}

function transformDef(): SchemaNode {
  return {
    type: 'array',
    description: 'Array of transform entries. Each entry has exactly one function key.',
    items: {
      oneOf: TRANSFORM_FUNCTIONS.map((fn) => transformEntry(fn)),
    },
  };
}

function transformEntry(fn: string): SchemaNode {
  if (fn === 'translate3d') {
    return {
      type: 'object',
      additionalProperties: false,
      properties: {
        translate3d: {
          type: 'array',
          minItems: 3,
          maxItems: 3,
          items: { type: 'number' },
        },
        unit: { enum: LENGTH_UNITS },
      },
      required: ['translate3d', 'unit'],
    };
  }
  if (fn === 'scale' || fn === 'scaleX' || fn === 'scaleY') {
    return {
      type: 'object',
      additionalProperties: false,
      properties: { [fn]: { type: 'number' } },
      required: [fn],
    };
  }
  if (
    fn === 'translate' ||
    fn === 'translateX' ||
    fn === 'translateY'
  ) {
    return {
      type: 'object',
      additionalProperties: false,
      properties: {
        [fn]: { type: 'number' },
        unit: { enum: LENGTH_UNITS },
      },
      required: [fn, 'unit'],
    };
  }
  // rotate, rotateX, rotateY, rotateZ, skew, skewX, skewY → angle
  return {
    type: 'object',
    additionalProperties: false,
    properties: {
      [fn]: { type: 'number' },
      unit: { enum: ANGLE_UNITS },
    },
    required: [fn, 'unit'],
  };
}

function fragmentDef(): SchemaNode {
  return {
    type: 'object',
    additionalProperties: false,
    properties: {
      tag: {
        enum: ['p', 'span', 'strong', 'em', 'code', 'br', 'small', 'a', 'img'],
      },
      text: { type: 'string' },
      attrs: {
        type: 'object',
        description: 'Per-tag attribute allowlist. See design v0.4 §3.4.',
      },
    },
    required: ['tag'],
  };
}

/**
 * Render the schema as a Markdown table for human reference.
 *
 * Format: simple field table per layer type, layered.
 */
export function buildSchemaMarkdown(): string {
  const lines: string[] = [];
  lines.push('# agentloupe v0.1 — Spec field reference');
  lines.push('');
  lines.push('Top-level:');
  lines.push('');
  lines.push('| field | type | required | notes |');
  lines.push('|---|---|---|---|');
  lines.push('| layers | array of Layer | yes | top-level ordered list |');
  lines.push('');
  lines.push('Layer types:');
  lines.push('');
  lines.push('| type | required fields | optional fields |');
  lines.push('|---|---|---|');
  lines.push('| box | (none) | id, grid, background, radius, box_shadow, pad, gap, transform, fragments, children |');
  lines.push('| heading | text | id, grid, size (default 32), weight (default 700), color, align, transform |');
  lines.push('| paragraph | text | id, grid, size (default 16), color, align, transform, fragments |');
  lines.push('| link | text, href | id, grid, variant (inline/button), target (_self/_blank), transform |');
  lines.push('| image | src, alt | id, grid, width, height, object_fit, transform |');
  lines.push('| input | input_type | id, grid, placeholder, name, transform |');
  lines.push('| list | items | id, grid, variant (ul/ol), transform |');
  lines.push('');
  lines.push('Grid:');
  lines.push('');
  lines.push('| field | type | required | default |');
  lines.push('|---|---|---|---|');
  lines.push('| cols | number | no | 12 |');
  lines.push('| col | number | yes | — | (1-indexed)');
  lines.push('| span | number | yes | — |');
  lines.push('| gap | number | no | 0 | (px)');
  lines.push('');
  lines.push('Transform functions:');
  lines.push('');
  for (const fn of TRANSFORM_FUNCTIONS) {
    lines.push(`- \`${fn}\``);
  }
  lines.push('');
  lines.push('Units:');
  lines.push('- length: `px`, `%`');
  lines.push('- angle: `deg`, `rad`, `turn`');
  lines.push('');
  lines.push('Color:');
  lines.push('- Hex: `#RGB`, `#RGBA`, `#RRGGBB`, `#RRGGBBAA`');
  lines.push('- Functional: `rgb(r,g,b)`, `rgba(r,g,b,a)`');
  lines.push('');
  lines.push('box-shadow format:');
  lines.push('```');
  lines.push('0px 8px 24px 0px rgba(0, 0, 0, 0.08)');
  lines.push('```');
  lines.push('');
  return lines.join('\n');
}
