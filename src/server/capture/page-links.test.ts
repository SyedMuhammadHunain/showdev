import { describe, expect, it } from 'vitest';
import { pageChoices, type FoundLink } from './page-links.ts';

const SITE = 'https://example.com/';
const link = (href: string, text = '', extra: Partial<FoundLink> = {}): FoundLink => ({
  href: new URL(href, SITE).href,
  text,
  isMenu: false,
  isDownload: false,
  ...extra,
});
const urls = (links: FoundLink[], entered = SITE, shown = entered) =>
  pageChoices(links, { url: entered, shownUrl: shown, title: 'Home' }).map(({ url }) => url);

describe('pageChoices', () => {
  it('lists the entered page first, then menu links, then the rest in order', () => {
    const choices = pageChoices(
      [
        link('/blog', 'Blog'),
        link('/pricing', '  Our\n pricing ', { isMenu: true }),
        link('/work'),
      ],
      { url: SITE, shownUrl: SITE, title: 'Home' },
    );
    expect(choices).toEqual([
      { url: SITE, name: 'Home' },
      { url: `${SITE}pricing`, name: 'Our pricing' },
      { url: `${SITE}blog`, name: 'Blog' },
      { url: `${SITE}work`, name: '/work' },
    ]);
  });

  it.each([
    'https://other.test/page',
    'https://blog.example.com/',
    'mailto:me@example.com',
    'javascript:void(0)',
    '/brochure.pdf',
    '/photo.JPG',
    '/release.zip',
    '/login',
    '/account/sign-in',
    '/logout',
    '/users/sign_out',
    '/auth/LogIn.php',
    '#top',
    '/#features',
    '/?ref=nav',
    '/index.html',
  ])('leaves out %s', (href) => {
    expect(urls([link(href)])).toEqual([SITE]);
  });

  it('leaves out downloads and links that say they sign in or out', () => {
    expect(
      urls([
        link('/get', 'Get it', { isDownload: true }),
        link('/enter', 'Sign in'),
        link('/leave', 'Log out'),
      ]),
    ).toEqual([SITE]);
  });

  it('keeps pages that only mention signing in', () => {
    expect(urls([link('/blog/sign-in-with-us', 'How to sign in safely')])).toHaveLength(2);
  });

  it('keeps one of the links that differ only by section, query or a final slash', () => {
    expect(urls([link('/docs#a'), link('/docs?tab=2'), link('/docs/'), link('/docs')])).toEqual([
      SITE,
      `${SITE}docs`,
    ]);
  });

  it('judges "same website" by where the entered link ended up', () => {
    const moved = 'https://www.example.com/en/';
    expect(
      urls(
        [link('https://www.example.com/en/', 'Home'), link('https://www.example.com/en/about')],
        SITE,
        moved,
      ),
    ).toEqual([SITE, 'https://www.example.com/en/about']);
  });

  it('stops listing after 30 pages', () => {
    expect(urls(Array.from({ length: 50 }, (_, i) => link(`/p${i}`)))).toHaveLength(30);
  });
});
