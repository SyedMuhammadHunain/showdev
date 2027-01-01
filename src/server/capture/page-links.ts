import type { PageChoice } from '../../shared/types.ts';

const MAX_LISTED = 30;
const MAX_NAME_LENGTH = 60;

const FILE_PATH =
  /\.(pdf|zip|gz|tgz|rar|7z|exe|dmg|apk|msi|png|jpe?g|gif|webp|avif|svg|ico|mp4|webm|mov|mp3|wav|css|js|json|xml|rss|atom|txt|csv|docx?|xlsx?|pptx?|woff2?|ttf)$/i;
/** A path segment or a link's whole text that signs the visitor in or out. */
const SIGN_SEGMENT = /\/(log|sign)[-_]?(in|out|off|on)(\.\w+)?(\/|$)/i;
const SIGN_TEXT = /^(log|sign)[- ]?(in|out|off|on)$/i;

export interface FoundLink {
  /** Absolute, as the browser resolves it. */
  href: string;
  text: string;
  /** In the site's header or navigation. */
  isMenu: boolean;
  isDownload: boolean;
}

interface Entered {
  url: string;
  /** Where the browser ended up, which may differ after redirects. */
  shownUrl: string;
  title: string;
}

/** Links that name the same page have the same key: no section, query or final slash. */
function keyOf(url: URL): string {
  return url.pathname.replace(/\/(index\.html?)?$/i, '') || '/';
}

/** The entered page, then the pages of the same website that it links to, menu links first. */
export function pageChoices(links: readonly FoundLink[], entered: Entered): PageChoice[] {
  const site = new URL(entered.shownUrl);
  const seen = new Set([keyOf(site), keyOf(new URL(entered.url))]);
  const choices: PageChoice[] = [{ url: entered.url, name: entered.title }];
  const menuFirst = [...links].sort((a, b) => Number(b.isMenu) - Number(a.isMenu));

  for (const { href, text, isDownload } of menuFirst) {
    if (choices.length >= MAX_LISTED) break;
    const url = URL.parse(href);
    const name = text.replace(/\s+/g, ' ').trim();
    if (!url || url.origin !== site.origin || isDownload) continue;
    if (FILE_PATH.test(url.pathname) || SIGN_SEGMENT.test(url.pathname) || SIGN_TEXT.test(name)) {
      continue;
    }
    if (seen.has(keyOf(url))) continue;
    seen.add(keyOf(url));
    url.hash = '';
    choices.push({ url: url.href, name: name.slice(0, MAX_NAME_LENGTH) || url.pathname });
  }
  return choices;
}
