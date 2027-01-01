import { afterAll, beforeAll, expect, it } from 'vitest';
import { launchBrowser } from '../../src/server/capture/launch-browser.ts';
import { loadLazyContent } from '../../src/server/capture/prepare-page.ts';
import { startFixtureSite } from '../fixture-server.ts';

let site: Awaited<ReturnType<typeof startFixtureSite>>;
beforeAll(async () => {
  site = await startFixtureSite();
});
afterAll(() => site.stop());

it('loads a lazy image that scrolling past did not start, as on a slow computer', async () => {
  const browser = await launchBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(site.url);
    // A slow computer can skip the moment when the image is near the screen.
    await page.evaluate(() => {
      window.scrollTo = () => {};
    });
    await loadLazyContent(page, 10_000);
    const width = await page.evaluate(() => document.querySelector('img')!.naturalWidth);
    expect(width).toBeGreaterThan(0);
  } finally {
    await browser.close();
  }
});
