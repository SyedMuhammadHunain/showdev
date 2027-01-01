import type { Page } from 'playwright';
import type { PageChoice } from '../../shared/types.ts';
import { launchBrowser } from './launch-browser.ts';
import { openPage, tooSlow } from './open-page.ts';
import { pageChoices, type FoundLink } from './page-links.ts';
import { captureProgress } from './progress.ts';

const TOTAL_TIMEOUT_MS = 90_000;

/** Opens the entered page and lists what it links to. Reads only: nothing is clicked. */
export async function findPages(url: string): Promise<PageChoice[]> {
  const browser = await launchBrowser();
  let timedOut = false;
  const watchdog = setTimeout(() => {
    timedOut = true;
    void browser.close().catch(() => {});
  }, TOTAL_TIMEOUT_MS);

  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      acceptDownloads: false,
    });
    const page = await context.newPage();
    captureProgress.set('Looking for pages');
    await openPage(page, url);
    try {
      const title = (await page.title()).trim() || new URL(url).hostname;
      return pageChoices(await readLinks(page), { url, shownUrl: page.url(), title });
    } catch (error) {
      if (timedOut) throw error;
      // The page itself opened, so it can still be captured alone.
      console.error('Links were not read:', error);
      return [{ url, name: new URL(url).hostname }];
    }
  } catch (error) {
    if (timedOut) throw tooSlow(error);
    throw error;
  } finally {
    clearTimeout(watchdog);
    captureProgress.set('');
    await browser.close();
  }
}

// No named inner functions: see prepare-page.ts.
function readLinks(page: Page): Promise<FoundLink[]> {
  return page.evaluate(() =>
    Array.from(document.links, (link) => ({
      href: link.href,
      text: link.textContent?.trim() || link.getAttribute('aria-label') || '',
      isMenu:
        link.closest('nav, header, [role="navigation"], [role="menubar"]') !== null &&
        link.closest('footer') === null,
      isDownload: link.hasAttribute('download'),
    })),
  );
}
