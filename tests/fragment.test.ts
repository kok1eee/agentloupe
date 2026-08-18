import { describe, it, expect } from 'vitest';
import { validateFragment, validateFragments, isAllowedUrl } from '../src/fragment.js';
import { SpecError } from '../src/errors.js';

describe('isAllowedUrl', () => {
  it('accepts http', () => {
    expect(() => isAllowedUrl('http://example.com', '/x')).not.toThrow();
  });
  it('accepts https', () => {
    expect(() => isAllowedUrl('https://example.com/path', '/x')).not.toThrow();
  });
  it('accepts mailto', () => {
    expect(() => isAllowedUrl('mailto:foo@bar.com', '/x')).not.toThrow();
  });
  it('accepts tel', () => {
    expect(() => isAllowedUrl('tel:+1234567890', '/x')).not.toThrow();
  });
  it('accepts absolute path', () => {
    expect(() => isAllowedUrl('/start', '/x')).not.toThrow();
    expect(() => isAllowedUrl('./start.html', '/x')).not.toThrow();
    expect(() => isAllowedUrl('../sibling/page', '/x')).not.toThrow();
  });
  it('rejects javascript', () => {
    expect(() => isAllowedUrl('javascript:alert(1)', '/x')).toThrow(SpecError);
  });
  it('rejects data', () => {
    expect(() => isAllowedUrl('data:text/html,<script>alert(1)</script>', '/x')).toThrow(SpecError);
  });
  it('rejects vbscript', () => {
    expect(() => isAllowedUrl('vbscript:msgbox(1)', '/x')).toThrow(SpecError);
  });
  it('rejects relative without scheme', () => {
    expect(() => isAllowedUrl('foo', '/x')).toThrow(SpecError);
  });
});

describe('validateFragment', () => {
  it('accepts simple text fragment', () => {
    const f = validateFragment({ tag: 'strong', text: 'Important' }, '/f');
    expect(f).toEqual({ tag: 'strong', text: 'Important' });
  });

  it('accepts <br> without text', () => {
    const f = validateFragment({ tag: 'br' }, '/f');
    expect(f).toEqual({ tag: 'br' });
  });

  it('accepts <a> with href/title', () => {
    const f = validateFragment(
      { tag: 'a', text: 'click', attrs: { href: '/start', title: 'go' } },
      '/f',
    );
    expect(f.tag).toBe('a');
    expect(f.attrs?.href).toBe('/start');
  });

  it('rejects unknown tag', () => {
    expect(() => validateFragment({ tag: 'script', text: 'x' }, '/f')).toThrow(SpecError);
    expect(() => validateFragment({ tag: 'iframe', text: 'x' }, '/f')).toThrow(SpecError);
  });

  it('rejects attrs not allowed for the tag', () => {
    expect(() =>
      validateFragment({ tag: 'span', text: 'x', attrs: { href: '/x' } }, '/f'),
    ).toThrow(/does not allow attribute/);
    expect(() =>
      validateFragment({ tag: 'p', text: 'x', attrs: { class: 'foo' } }, '/f'),
    ).toThrow(/forbidden/);
  });

  it('rejects non-string attrs', () => {
    expect(() =>
      validateFragment({ tag: 'a', text: 'x', attrs: { href: 42 } }, '/f'),
    ).toThrow(/must be a string/);
  });

  it('rejects javascript: href', () => {
    expect(() =>
      validateFragment(
        { tag: 'a', text: 'x', attrs: { href: 'javascript:alert(1)' } },
        '/f',
      ),
    ).toThrow(SpecError);
  });

  it('rejects javascript: src on img', () => {
    expect(() =>
      validateFragment(
        { tag: 'img', attrs: { src: 'javascript:alert(1)', alt: 'x' } },
        '/f',
      ),
    ).toThrow(SpecError);
  });

  it('requires rel=noopener noreferrer for target=_blank', () => {
    expect(() =>
      validateFragment(
        { tag: 'a', text: 'x', attrs: { href: '/x', target: '_blank' } },
        '/f',
      ),
    ).toThrow(/noopener.*noreferrer/);
  });

  it('accepts target=_blank with proper rel', () => {
    expect(() =>
      validateFragment(
        {
          tag: 'a',
          text: 'x',
          attrs: { href: '/x', target: '_blank', rel: 'noopener noreferrer' },
        },
        '/f',
      ),
    ).not.toThrow();
  });

  it('forbids class/style/id universal attrs', () => {
    for (const attr of ['class', 'style', 'id']) {
      expect(() =>
        validateFragment({ tag: 'span', text: 'x', attrs: { [attr]: 'foo' } }, '/f'),
      ).toThrow(/forbidden/);
    }
  });

  it('forbids data- and aria- attrs', () => {
    expect(() =>
      validateFragment({ tag: 'span', text: 'x', attrs: { 'data-x': 'foo' } }, '/f'),
    ).toThrow(/forbidden/);
    expect(() =>
      validateFragment({ tag: 'span', text: 'x', attrs: { 'aria-label': 'foo' } }, '/f'),
    ).toThrow(/forbidden/);
  });

  it('rejects non-object fragment', () => {
    expect(() => validateFragment('foo', '/f')).toThrow(SpecError);
    expect(() => validateFragment(null, '/f')).toThrow(SpecError);
    expect(() => validateFragment([1, 2], '/f')).toThrow(SpecError);
  });

  it('rejects non-string text', () => {
    expect(() => validateFragment({ tag: 'span', text: 42 }, '/f')).toThrow(SpecError);
  });
});

describe('validateFragments', () => {
  it('returns empty for undefined', () => {
    expect(validateFragments(undefined, '/f')).toEqual([]);
  });

  it('rejects non-array', () => {
    expect(() => validateFragments('foo', '/f')).toThrow(/array/);
  });

  it('validates each fragment', () => {
    const result = validateFragments(
      [
        { tag: 'strong', text: 'Important:' },
        { tag: 'span', text: ' listen.' },
      ],
      '/f',
    );
    expect(result).toHaveLength(2);
  });

  it('reports correct path on bad fragment', () => {
    try {
      validateFragments([{ tag: 'strong', text: 'x' }, { tag: 'script', text: 'y' }], '/f');
      expect.fail();
    } catch (e) {
      expect((e as SpecError).path).toBe('/f/1');
    }
  });
});
