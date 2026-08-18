/**
 * Public library API — design v0.4 §4.3.
 *
 * Named exports only. No default export (avoid dual-package hazard).
 */

// Spec model
export type {
  Spec,
  Layer,
  LayerType,
  BoxLayer,
  HeadingLayer,
  ParagraphLayer,
  LinkLayer,
  ImageLayer,
  InputLayer,
  ListLayer,
  GridSpec,
  TransformEntry,
  Fragment,
  FragmentTag,
  RenderMeta,
  RenderOutput,
} from './types.js';
export { FRAGMENT_ATTR_ALLOWLIST } from './types.js';

// Spec parsing + validation
export { loadSpec, parseInput, validateSpec, detectFormat } from './spec.js';

// Validation helpers
export { parseBoxShadow, parseColor, isValidBoxShadow, BOX_SHADOW_RE, COLOR_RE } from './box_shadow.js';
export {
  validateTransformEntry,
  validateTransforms,
  serializeTransformEntry,
  serializeTransforms,
  TRANSFORM_FUNCTIONS,
  LENGTH_FUNCTIONS,
  ANGLE_FUNCTIONS,
  NUMBER_FUNCTIONS,
  LENGTH_UNITS,
  ANGLE_UNITS,
} from './transform.js';
export { validateFragment, validateFragments, isAllowedUrl } from './fragment.js';

// Error types
export { SpecError, levenshtein, jsonPointer, isValidJsonPointer } from './errors.js';
export type { SpecErrorCode, SpecErrorLevel, SpecErrorJSON, JsonPointer } from './errors.js';

// Renderers
export { render, renderWithMeta } from './render_html.js';
export { buildLayout } from './layout.js';

// Schema
export { buildSchema, buildSchemaMarkdown } from './schema.js';

// Presets
export { cardPreset, getPreset, PRESETS } from './presets.js';
export type { PresetName } from './presets.js';

// Version
export { VERSION } from './version.js';
