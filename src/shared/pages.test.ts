import { describe, expect, it } from 'vitest';
import { pageLink, pageNames } from './pages.ts';

describe('pageLink', () => {
  it.each([
    ['/pricing', 'https://example.com/pricing'],
    [' /docs?tab=1 ', 'https://example.com/docs?tab=1'],
    ['https://other.test/work', 'https://other.test/work'],
    ['other.test', 'other.test'],
    ['//other.test/x', '//other.test/x'],
  ])('reads %j as %s', (typed, link) => {
    expect(pageLink(typed, 'https://example.com/about/team')).toBe(link);
  });
});

describe('pageNames', () => {
  const page = (title: string, sourceUrl: string) => ({ title, sourceUrl });

  it('uses the titles', () => {
    expect(
      pageNames([page('Home', 'https://a.test/'), page('Pricing', 'https://a.test/pricing')]),
    ).toEqual(['Home', 'Pricing']);
  });

  it('adds the address where titles are the same', () => {
    const pages = [
      page('Acme', 'https://a.test/'),
      page('Acme', 'https://a.test/pricing'),
      page('Blog', 'https://a.test/blog'),
    ];
    expect(pageNames(pages)).toEqual(['Acme (a.test/)', 'Acme (a.test/pricing)', 'Blog']);
  });
});
