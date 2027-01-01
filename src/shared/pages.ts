import type { CapturedPage } from './types.ts';

export const MAX_PAGES = 6;
/** How many of the found pages are ticked to begin with: the entered one and the next three. */
export const TICKED_PAGES = 4;

/** What the user typed to add a page: a path on the entered website, or a link to any website. */
export function pageLink(input: string, siteUrl: string): string {
  const text = input.trim();
  // Two slashes would name another host.
  return text.startsWith('/') && !text.startsWith('//') ? new URL(text, siteUrl).href : text;
}

/**
 * One name per page: its title. Where titles are the same the address comes first, as that is
 * what tells the pages apart when a narrow list cuts the name short.
 */
export function pageNames(pages: readonly Pick<CapturedPage, 'title' | 'sourceUrl'>[]): string[] {
  return pages.map(({ title, sourceUrl }) => {
    const alike = pages.filter((page) => page.title === title);
    if (alike.length === 1) return title;
    const { host, pathname } = new URL(sourceUrl);
    const isOneSite = alike.every((page) => new URL(page.sourceUrl).host === host);
    return `${isOneSite ? '' : host}${pathname} (${title})`;
  });
}
