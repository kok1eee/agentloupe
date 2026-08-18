/**
 * fragment escape hatch — design v0.4 §3.4 (Locked).
 *
 * Each fragment is a single tag with allowed text and (per-tag) attribute
 * allowlist. URL-bearing attributes (`href`, `src`) are scheme-validated.
 * v0.1 forbids universal attrs (`class`, `style`, `id`, `data-*`, `aria-*`).
 */

import { SpecError } from './errors.js';
import { FRAGMENT_ATTR_ALLOWLIST, type Fragment, type FragmentTag } from './types.js';

/**
 * URL scheme allowlist for `href` / `src`.
 *
 * Accept: http:, https:, mailto:, tel:, and absolute paths (/... or ./ or ../).
 * Reject: javascript:, data:, vbscript:, and any other scheme.
 */
const ALLOWED_URL_SCHEMES = new Set(['http:', 'https:', 'mailto:', 'tel:']);

/**
 * Validate that a value is a URL with an allowed scheme.
 */
export function isAllowedUrl(value: string, path: string): void {
  const trimmed = value.trim();
  // Absolute path or relative path
  if (trimmed.startsWith('/') || trimmed.startsWith('./') || trimmed.startsWith('../')) {
    return;
  }
  // Extract scheme
  const schemeMatch = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(trimmed);
  if (!schemeMatch) {
    throw new SpecError({
      code: 'invalid_url_scheme',
      path,
      value,
      expected: 'http: | https: | mailto: | tel: | /path | ./path | ../path',
      fix: `"${value}" has no scheme. Use an absolute path like "/start" or a relative path like "./start.html".`,
    });
  }
  const scheme = (schemeMatch[1] ?? '').toLowerCase() + ':';
  if (!ALLOWED_URL_SCHEMES.has(scheme)) {
    throw new SpecError({
      code: 'invalid_url_scheme',
      path,
      value,
      expected: `one of: ${[...ALLOWED_URL_SCHEMES].join(', ')}`,
      fix: `"${scheme}" is not allowed. javascript:, data:, and other dangerous schemes are rejected.`,
    });
  }
}

/**
 * Validate a single fragment.
 */
export function validateFragment(fragment: unknown, path: string): Fragment {
  if (typeof fragment !== 'object' || fragment === null || Array.isArray(fragment)) {
    throw new SpecError({
      code: 'unsafe_fragment',
      path,
      value: fragment,
      expected: 'fragment object { tag, text?, attrs? }',
      fix: 'Each fragment must be an object with a single tag and optional text + attrs.',
    });
  }
  const obj = fragment as Record<string, unknown>;
  const { tag, text, attrs } = obj;

  if (typeof tag !== 'string' || !(tag in FRAGMENT_ATTR_ALLOWLIST)) {
    throw new SpecError({
      code: 'unsafe_fragment',
      path,
      value: obj,
      expected: `tag: ${Object.keys(FRAGMENT_ATTR_ALLOWLIST).join(', ')}`,
      fix: `"${tag}" is not an allowed fragment tag. Use one of: ${Object.keys(FRAGMENT_ATTR_ALLOWLIST).join(', ')}.`,
    });
  }
  const tagName = tag as FragmentTag;
  const allowedAttrs = FRAGMENT_ATTR_ALLOWLIST[tagName];

  if (text !== undefined && typeof text !== 'string') {
    throw new SpecError({
      code: 'unsafe_fragment',
      path,
      value: text,
      expected: 'string',
      fix: 'Fragment text must be a string.',
    });
  }

  if (attrs === undefined) {
    return { tag: tagName, text: text as string | undefined };
  }
  if (typeof attrs !== 'object' || attrs === null || Array.isArray(attrs)) {
    throw new SpecError({
      code: 'unsafe_fragment',
      path,
      value: attrs,
      expected: 'object',
      fix: 'Fragment attrs must be an object map.',
    });
  }

  const attrObj = attrs as Record<string, unknown>;
  const attrKeys = Object.keys(attrObj);

  // Forbid universal attrs first (v0.1 conservative) — these are forbidden
  // regardless of tag.
  for (const forbidden of ['class', 'style', 'id']) {
    if (attrKeys.includes(forbidden)) {
      throw new SpecError({
        code: 'unsafe_fragment',
        path,
        value: forbidden,
        expected: '(forbidden in v0.1)',
        fix: `Attribute "${forbidden}" is forbidden on fragments in v0.1. v0.2 will allow data-loupe-* limited use.`,
      });
    }
  }
  for (const k of attrKeys) {
    if (k.startsWith('data-') || k.startsWith('aria-')) {
      throw new SpecError({
        code: 'unsafe_fragment',
        path,
        value: k,
        expected: '(forbidden in v0.1)',
        fix: `Attribute "${k}" is forbidden in v0.1. v0.2 will allow data-loupe-* limited use.`,
      });
    }
  }

  for (const k of attrKeys) {
    if (!allowedAttrs.includes(k)) {
      throw new SpecError({
        code: 'unsafe_fragment',
        path,
        value: k,
        expected: allowedAttrs.length === 0 ? '(no attrs allowed)' : allowedAttrs.join(', '),
        fix: `tag "<${tagName}>" does not allow attribute "${k}". Drop it or use a different tag.`,
      });
    }
    const v = attrObj[k];
    if (typeof v !== 'string') {
      throw new SpecError({
        code: 'unsafe_fragment',
        path,
        value: v,
        expected: 'string',
        fix: `Attribute "${k}" must be a string.`,
      });
    }
  }

  // URL scheme validation for href/src
  if (tagName === 'a' && typeof attrObj['href'] === 'string') {
    isAllowedUrl(attrObj['href'], `${path}/attrs/href`);
  }
  if (tagName === 'img' && typeof attrObj['src'] === 'string') {
    isAllowedUrl(attrObj['src'], `${path}/attrs/src`);
  }

  // target=_blank requires rel=noopener noreferrer
  if (tagName === 'a' && attrObj['target'] === '_blank') {
    const rel = attrObj['rel'];
    if (typeof rel !== 'string' || !rel.includes('noopener') || !rel.includes('noreferrer')) {
      throw new SpecError({
        code: 'unsafe_fragment',
        path,
        value: rel,
        expected: 'rel containing both "noopener" and "noreferrer"',
        fix: 'target="_blank" requires rel="noopener noreferrer" to prevent reverse-tabnabbing.',
      });
    }
  }

  const result: Fragment = { tag: tagName, text: text as string | undefined };
  if (attrs !== undefined) {
    result.attrs = attrObj as Record<string, string>;
  }
  return result;
}

/**
 * Validate an array of fragments.
 */
export function validateFragments(fragments: unknown, path: string): Fragment[] {
  if (fragments === undefined || fragments === null) return [];
  if (!Array.isArray(fragments)) {
    throw new SpecError({
      code: 'unsafe_fragment',
      path,
      value: fragments,
      expected: 'array of fragment objects',
      fix: 'fragments must be an array. Example: [{ tag: "strong", text: "Important" }, { tag: "span", text: " listen" }].',
    });
  }
  return fragments.map((f, i) => validateFragment(f, `${path}/${i}`));
}
