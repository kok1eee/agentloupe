/**
 * Public library API — design v0.4 §4.3.
 *
 * Named exports only. No default export (avoid dual-package hazard).
 */

// Validation helpers
export {
  BOX_SHADOW_RE,
  COLOR_RE,
  isValidBoxShadow,
  parseBoxShadow,
  parseColor,
} from './box_shadow.js';
export type { JsonPointer, SpecErrorCode, SpecErrorJSON, SpecErrorLevel } from './errors.js';
// Error types
export { isValidJsonPointer, jsonPointer, levenshtein, SpecError } from './errors.js';
export { isAllowedUrl, validateFragment, validateFragments } from './fragment.js';
export { buildLayout } from './layout.js';
export type { PresetName } from './presets.js';
// Presets
export { cardPreset, getPreset, PRESETS } from './presets.js';
// Renderers
export { render, renderWithMeta } from './render_html.js';
// Schema
export { buildSchema, buildSchemaMarkdown } from './schema.js';
// Spec parsing + validation
export { detectFormat, loadSpec, parseInput, validateSpec } from './spec.js';
export {
  ANGLE_FUNCTIONS,
  ANGLE_UNITS,
  LENGTH_FUNCTIONS,
  LENGTH_UNITS,
  NUMBER_FUNCTIONS,
  serializeTransformEntry,
  serializeTransforms,
  TRANSFORM_FUNCTIONS,
  validateTransformEntry,
  validateTransforms,
} from './transform.js';
// Spec model
export type {
  BoxLayer,
  Fragment,
  FragmentTag,
  GridSpec,
  HeadingLayer,
  ImageLayer,
  InputLayer,
  Layer,
  LayerType,
  LinkLayer,
  ListLayer,
  ParagraphLayer,
  RenderMeta,
  RenderOutput,
  Spec,
  TransformEntry,
} from './types.js';
export { FRAGMENT_ATTR_ALLOWLIST } from './types.js';

// Version
export { VERSION } from './version.js';
