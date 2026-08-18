import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { render, renderWithMeta } from '../src/render_html.js';
import { loadSpec } from '../src/spec.js';

const CANONICAL = `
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

describe('render — canonical example', () => {
  it('produces HTML containing expected elements', () => {
    const { spec, errors } = loadSpec(CANONICAL);
    expect(errors).toEqual([]);
    const { html, css } = render(spec);
    expect(html).toContain('<!doctype html>');
    expect(html).toContain('<h2');
    expect(html).toContain('Built for the front-end engineer agent.');
    expect(html).toContain('<a class="L1_c2"');
    expect(html).toContain('href="/start"');
    expect(html).toContain('Try it');
    expect(css).toContain('grid-column: 1 / span 4');
    expect(css).toContain('grid-column: 5 / span 8');
    expect(css).toContain('box-shadow: 0px 8px 24px 0px rgba(0, 0, 0, 0.08)');
  });

  it('escapes HTML in text', () => {
    const { spec } = loadSpec(`
layers:
  - type: heading
    text: "<script>alert(1)</script>"
`);
    const { html } = render(spec);
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('escapes HTML in link href', () => {
    const { spec } = loadSpec(`
layers:
  - type: link
    text: "x"
    href: '"/><script>alert(1)</script>'
`);
    const { html } = render(spec);
    expect(html).not.toContain('<script>alert(1)</script>');
  });
});

describe('render — fragments', () => {
  it('renders fragments inline', () => {
    const { spec } = loadSpec(`
layers:
  - type: paragraph
    text: "fallback"
    fragments:
      - { tag: strong, text: "Important:" }
      - { tag: span, text: " listen." }
`);
    const { html } = render(spec);
    expect(html).toContain('<strong>Important:</strong>');
    expect(html).toContain('<span> listen.</span>');
  });

  it('renders <br> as self-closing', () => {
    const { spec } = loadSpec(`
layers:
  - type: paragraph
    text: "x"
    fragments:
      - { tag: br }
      - { tag: span, text: "after" }
`);
    const { html } = render(spec);
    expect(html).toContain('<br />');
  });
});

describe('render — link variant', () => {
  it('renders button variant with default styling', () => {
    const { spec } = loadSpec(`
layers:
  - type: link
    text: "Click"
    href: "/x"
    variant: button
`);
    const { css } = render(spec);
    expect(css).toContain('border-radius: 4px');
  });
});

describe('render — image', () => {
  it('renders img with src, alt, width, height', () => {
    const { spec } = loadSpec(`
layers:
  - type: image
    src: "/img.png"
    alt: "Picture"
    width: 200
    height: 100
    object_fit: cover
`);
    const { html } = render(spec);
    expect(html).toContain('<img');
    expect(html).toContain('src="/img.png"');
    expect(html).toContain('alt="Picture"');
    expect(html).toContain('width="200"');
    expect(html).toContain('height="100"');
    expect(html).toContain('object-fit: cover');
  });
});

describe('render — list', () => {
  it('renders ul by default', () => {
    const { spec } = loadSpec(`
layers:
  - type: list
    variant: ul
    items:
      - { text: "a" }
      - { text: "b" }
`);
    const { html } = render(spec);
    expect(html).toContain('<ul');
    expect(html).toContain('<li>a</li>');
    expect(html).toContain('<li>b</li>');
  });

  it('renders ol when variant=ol', () => {
    const { spec } = loadSpec(`
layers:
  - type: list
    variant: ol
    items:
      - { text: "first" }
`);
    const { html } = render(spec);
    expect(html).toContain('<ol');
  });
});

describe('render — input', () => {
  it('renders text input', () => {
    const { spec } = loadSpec(`
layers:
  - type: input
    input_type: email
    placeholder: "you@example.com"
    name: "email"
`);
    const { html } = render(spec);
    expect(html).toContain('<input');
    expect(html).toContain('type="email"');
    expect(html).toContain('placeholder="you@example.com"');
    expect(html).toContain('name="email"');
  });
});

describe('render — transform', () => {
  it('renders transform value', () => {
    const { spec } = loadSpec(`
layers:
  - type: box
    transform:
      - { translateX: 20, unit: "px" }
      - { rotate: 12, unit: "deg" }
`);
    const { css } = render(spec);
    expect(css).toContain('transform: translateX(20px) rotate(12deg)');
  });
});

describe('render — id', () => {
  it('emits id attribute on box', () => {
    const { spec } = loadSpec(`
layers:
  - type: box
    id: "container"
`);
    const { html } = render(spec);
    expect(html).toContain('id="container"');
  });
});

describe('renderWithMeta', () => {
  it('includes source path in HTML comment', () => {
    const { spec } = loadSpec(CANONICAL);
    const { html } = renderWithMeta(spec, {
      version: '0.1.0',
      sourcePath: 'examples/card.loupe.yml',
    });
    expect(html).toContain('generated by agentloupe 0.1.0 from examples/card.loupe.yml');
  });

  it('omits comment when no sourcePath', () => {
    const { spec } = loadSpec(CANONICAL);
    const { html } = renderWithMeta(spec, { version: '0.1.0' });
    expect(html).not.toContain('generated by agentloupe');
  });
});

describe('render — byte-identical purity', () => {
  it('same spec → same output (2 runs identical)', () => {
    const { spec } = loadSpec(CANONICAL);
    const r1 = render(spec);
    const r2 = render(spec);
    expect(r1.html).toBe(r2.html);
    expect(r1.css).toBe(r2.css);
  });

  it('render() and renderWithMeta() with no source path produce same HTML', () => {
    const { spec } = loadSpec(CANONICAL);
    const r1 = render(spec);
    const r2 = renderWithMeta(spec, { version: '0.1.0' });
    expect(r1.html).toBe(r2.html);
  });

  it('sha256 of canonical example is stable', () => {
    const { spec } = loadSpec(CANONICAL);
    const { html } = render(spec);
    const hash = createHash('sha256').update(html).digest('hex');
    expect(hash).toHaveLength(64);
    // Pinning the hash locks byte-identical contract. If this changes,
    // that's a breaking change for `scripts/build_examples.ts`.
    expect(hash).toBe('2060b1166a5eb4e5bcfcfa53aa135ea626d19984ed46ea50675817c81182d2b5');
  });
});
