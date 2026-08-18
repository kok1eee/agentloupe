/**
 * preset: card — design v0.4 §3.6.
 *
 * The single v0.1 preset. Loaded by `agentloupe new --preset card`.
 * Kept in sync with examples/card.loupe.yml.
 */

import type { Spec } from './types.js';

export const cardPreset: Spec = {
  layers: [
    {
      type: 'box',
      grid: { cols: 12, col: 1, span: 4, gap: 16 },
      pad: 24,
      radius: 12,
      background: '#ffffff',
      box_shadow: '0px 8px 24px 0px rgba(0, 0, 0, 0.08)',
    },
    {
      type: 'box',
      grid: { cols: 12, col: 5, span: 8 },
      pad: 24,
      children: [
        {
          type: 'heading',
          text: 'Built for the front-end engineer agent.',
          size: 32,
          weight: 700,
        },
        {
          type: 'paragraph',
          text: 'Iterate with natural language.',
          size: 18,
        },
        {
          type: 'link',
          text: 'Try it',
          href: '/start',
          variant: 'inline',
        },
      ],
    },
  ],
};

/**
 * List of available preset names. v0.1 has only `card`.
 */
export const PRESETS = ['card'] as const;
export type PresetName = (typeof PRESETS)[number];

export function getPreset(name: string): Spec | null {
  if (name === 'card') return cardPreset;
  return null;
}
