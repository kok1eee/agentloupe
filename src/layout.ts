/**
 * Layout AST — design v0.4 §4.3.
 *
 * The layout AST is a normalized form of the spec, ready for rendering.
 * Spec passes through validateSpec (which already produces a Spec) and
 * layout.ts is a thin pass-through for now. Future v0.2+ may add derived
 * fields (computed widths, default column assignments, etc.) here.
 *
 * For v0.1, the AST is effectively the validated Spec.
 */

import type { Spec } from './types.js';

export type LayoutAst = Spec;

/**
 * Pure function: spec → AST. Identity in v0.1.
 */
export function buildLayout(spec: Spec): LayoutAst {
  return spec;
}
