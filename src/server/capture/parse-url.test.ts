import { describe, expect, it } from 'vitest';
import { parseSiteUrl } from './parse-url.ts';

describe('parseSiteUrl', () => {
  it.each([
    ['https://example.com/a?b=1', 'https://example.com/a?b=1'],
    ['  example.com  ', 'https://example.com/'],
    ['localhost:3000', 'http://localhost:3000/'],
    ['127.0.0.1:8080/x', 'http://127.0.0.1:8080/x'],
    ['example.com:8443', 'https://example.com:8443/'],
  ])('reads %s', (input, expected) => {
    expect(parseSiteUrl(input)).toBe(expected);
  });

  it.each(['file:///etc/passwd', 'javascript:alert(1)', 'mailto:a@b.c', 'ftp://x.y', 'http://', 'two words'])(
    'rejects %s',
    (input) => {
      expect(() => parseSiteUrl(input)).toThrow('does not look like a website link');
    },
  );
});
