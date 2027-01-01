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

  // The address leads, as a narrow list cuts off the end.
  it('starts with the path where titles are the same', () => {
    const pages = [
      page('Acme', 'https://a.test/'),
      page('Acme', 'https://a.test/pricing'),
      page('Blog', 'https://a.test/blog'),
    ];
    expect(pageNames(pages)).toEqual(['/ (Acme)', '/pricing (Acme)', 'Blog']);
  });

  it('starts with the host too where the same titles are on several websites', () => {
    const pages = [page('Home', 'https://a.test/'), page('Home', 'https://b.test/')];
    expect(pageNames(pages)).toEqual(['a.test/ (Home)', 'b.test/ (Home)']);
  });
});
