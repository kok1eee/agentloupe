/**
 * Core type definitions for agentloupe.
 *
 * Pure data model. No side effects, no runtime imports of other modules.
 * This file is the single source of truth for the agentloupe spec schema.
 *
 * Reference: design v0.4 §3.
 */

/**
 * A complete spec as the LLM (or human) emits it.
 */
export interface Spec {
  layers: Layer[];
}

/**
 * Discriminated union of all layer types.
 *
 * - `box` is the universal container; it can also be a leaf (no children).
 * - `heading` / `paragraph` / `link` / `image` / `input` / `list` are leaves.
 *
 * Reference: design v0.4 §3.4 table.
 */
export type Layer =
  | BoxLayer
  | HeadingLayer
  | ParagraphLayer
  | LinkLayer
  | ImageLayer
  | InputLayer
  | ListLayer;

/**
 * Type discriminator — matches the `type` field in the spec.
 */
export type LayerType = Layer['type'];

/**
 * Grid placement for a layer.
 *
 * - `cols`: total number of columns in the spec (default 12).
 * - `col`: 1-indexed starting column (1..cols).
 * - `span`: how many columns this layer occupies (>=1).
 * - `gap`: optional override for inter-row/column gap in px (default 0).
 *
 * Reference: design v0.4 §3.2 (Locked).
 */
export interface GridSpec {
  cols?: number;
  col: number;
  span: number;
  gap?: number;
}

/**
 * Box layer (`<div>` container / leaf).
 */
export interface BoxLayer {
  type: 'box';
  id?: string;
  grid?: GridSpec;
  background?: string;
  radius?: number;
  box_shadow?: string;
  pad?: number;
  gap?: number;
  transform?: TransformEntry[];
  fragments?: Fragment[];
  children?: Layer[];
}

/**
 * Heading layer (`<h2>`).
 */
export interface HeadingLayer {
  type: 'heading';
  id?: string;
  grid?: GridSpec;
  text: string;
  size?: number;
  weight?: number;
  color?: string;
  align?: 'left' | 'center' | 'right';
  transform?: TransformEntry[];
}

/**
 * Paragraph layer (`<p>`).
 */
export interface ParagraphLayer {
  type: 'paragraph';
  id?: string;
  grid?: GridSpec;
  text: string;
  size?: number;
  color?: string;
  align?: 'left' | 'center' | 'right';
  transform?: TransformEntry[];
  fragments?: Fragment[];
}

/**
 * Link layer (`<a>`).
 *
 * `href` is validated against the URL scheme allowlist at spec.ts.
 */
export interface LinkLayer {
  type: 'link';
  id?: string;
  grid?: GridSpec;
  text: string;
  href: string;
  variant?: 'inline' | 'button';
  target?: '_self' | '_blank';
  transform?: TransformEntry[];
}

/**
 * Image layer (`<img>`).
 *
 * `src` is validated against the URL scheme allowlist at spec.ts.
 */
export interface ImageLayer {
  type: 'image';
  id?: string;
  grid?: GridSpec;
  src: string;
  alt: string;
  width?: number;
  height?: number;
  object_fit?: 'cover' | 'contain' | 'fill' | 'none' | 'scale-down';
  transform?: TransformEntry[];
}

/**
 * Input layer (`<input>`). v0.1 limited to text-like inputs.
 */
export interface InputLayer {
  type: 'input';
  id?: string;
  grid?: GridSpec;
  input_type: 'text' | 'email' | 'password';
  placeholder?: string;
  name?: string;
  transform?: TransformEntry[];
}

/**
 * List layer (`<ul>` or `<ol>`).
 */
export interface ListLayer {
  type: 'list';
  id?: string;
  grid?: GridSpec;
  variant: 'ul' | 'ol';
  items: ListItem[];
  transform?: TransformEntry[];
}

/**
 * List item — leaf text only in v0.1 (nesting forbidden, see design v0.4 §3.4).
 */
export interface ListItem {
  text: string;
}

/**
 * Structured transform entry.
 *
 * Each entry is exactly one CSS transform function with one numeric value.
 * Reference: design v0.4 §3.3 (Locked Grammar).
 */
export type TransformEntry =
  | { translate: number; unit: 'px' | '%' }
  | { translateX: number; unit: 'px' | '%' }
  | { translateY: number; unit: 'px' | '%' }
  | { translate3d: [number, number, number]; unit: 'px' | '%' }
  | { scale: number }
  | { scaleX: number }
  | { scaleY: number }
  | { rotate: number; unit: 'deg' | 'rad' | 'turn' }
  | { rotateX: number; unit: 'deg' | 'rad' | 'turn' }
  | { rotateY: number; unit: 'deg' | 'rad' | 'turn' }
  | { rotateZ: number; unit: 'deg' | 'rad' | 'turn' }
  | { skew: number; unit: 'deg' | 'rad' | 'turn' }
  | { skewX: number; unit: 'deg' | 'rad' | 'turn' }
  | { skewY: number; unit: 'deg' | 'rad' | 'turn' };

/**
 * Structured escape hatch.
 *
 * Replaces v0.3's `raw` field. Each fragment is a single tag with allowed
 * text and (per-tag) attribute allowlist. URL-bearing attributes are
 * scheme-validated at spec.ts.
 *
 * Reference: design v0.4 §3.4.
 */
export interface Fragment {
  tag: FragmentTag;
  text?: string;
  attrs?: Record<string, string>;
}

/**
 * Allowed fragment tags.
 */
export type FragmentTag = 'p' | 'span' | 'strong' | 'em' | 'code' | 'br' | 'small' | 'a' | 'img';

/**
 * Allowed attributes per fragment tag.
 *
 * Empty array means no attrs allowed.
 */
export const FRAGMENT_ATTR_ALLOWLIST: Readonly<Record<FragmentTag, readonly string[]>> = {
  p: [],
  span: [],
  strong: [],
  em: [],
  code: [],
  br: [],
  small: [],
  a: ['href', 'title', 'target', 'rel'],
  img: ['src', 'alt', 'width', 'height'],
};

/**
 * Source metadata for `renderWithMeta`. Not part of the user-facing spec.
 */
export interface RenderMeta {
  version: string;
  sourcePath?: string;
}

/**
 * Output of render / renderWithMeta.
 */
export interface RenderOutput {
  html: string;
  css: string;
}
