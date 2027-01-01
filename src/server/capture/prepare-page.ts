import type { Page } from 'playwright';

// The functions passed to page.evaluate declare no named inner functions: tsx would wrap them
// in a helper that does not exist inside the browser.

const SCROLL_PAUSE_MS = 150;
const MAX_SCROLL_MS = 25_000;
const GROWTH_WAIT_MS = 600;
const ASSET_WAIT_MS = 5_000;
const SETTLE_MS = 500;

/** Full height of the document in CSS px. */
export function measureHeight(page: Page): Promise<number> {
  return page.evaluate(() => {
    const root = document.documentElement;
    const body = document.body;
    return Math.ceil(
      Math.max(
        root.scrollHeight,
        root.offsetHeight,
        root.clientHeight,
        body?.scrollHeight ?? 0,
        body?.offsetHeight ?? 0,
      ),
    );
  });
}

/**
 * Scrolls through the page so lazy content loads, then returns to the top.
 * Resolves to false if the end of the page was not reached.
 */
export async function loadLazyContent(page: Page, maxHeightPx: number): Promise<boolean> {
  let reachedEnd = false;
  const viewportHeightPx = page.viewportSize()?.height ?? 900;
  const stepPx = Math.floor(viewportHeightPx * 0.8);
  const deadline = Date.now() + MAX_SCROLL_MS;

  // The height is read again on each step because infinite pages grow while scrolling.
  for (let topPx = 0; topPx < maxHeightPx && Date.now() < deadline; topPx += stepPx) {
    await scrollTo(page, topPx);
    await page.waitForTimeout(SCROLL_PAUSE_MS);
    if (topPx + viewportHeightPx < (await measureHeight(page))) continue;
    // Pages that load more at the bottom need a moment before they grow.
    await page.waitForTimeout(GROWTH_WAIT_MS);
    if (topPx + viewportHeightPx < (await measureHeight(page))) continue;
    reachedEnd = true;
    break;
  }
  await scrollTo(page, 0);

  await page.evaluate(async (timeoutMs) => {
    const images = Array.from(document.images, (image) => {
      if (image.complete) return Promise.resolve();
      const settled = new Promise((resolve) => {
        image.addEventListener('load', resolve, { once: true });
        image.addEventListener('error', resolve, { once: true });
      });
      // On a slow computer the browser can miss that a lazy image came near the screen.
      image.loading = 'eager';
      return settled;
    });
    await Promise.race([
      Promise.all([document.fonts.ready, ...images]),
      new Promise((resolve) => setTimeout(resolve, timeoutMs)),
    ]);
  }, ASSET_WAIT_MS);
  await page.waitForTimeout(SETTLE_MS);
  return reachedEnd;
}

export function scrollTo(page: Page, topPx: number): Promise<void> {
  // 'instant' overrides sites that set smooth scrolling.
  return page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), topPx);
}

/** Puts sticky elements back in their normal place so they cannot follow the capture down. */
export function unstickElements(page: Page): Promise<void> {
  return page.evaluate(() => {
    for (const element of document.querySelectorAll<HTMLElement>('body *')) {
      if (getComputedStyle(element).position !== 'sticky') continue;
      element.style.setProperty('position', 'relative', 'important');
      element.style.setProperty('inset', 'auto', 'important');
    }
  });
}

/** Fixed elements belong to the first screen only, so they are hidden for the rest of the page. */
export function setFixedElementsHidden(page: Page, isHidden: boolean): Promise<void> {
  return page.evaluate((hide) => {
    if (!document.getElementById('demo-cr-fixed')) {
      const style = document.createElement('style');
      style.id = 'demo-cr-fixed';
      style.textContent =
        '[data-demo-cr-hidden] { visibility: hidden !important; transition: none !important; }';
      document.head.append(style);
    }
    for (const element of document.querySelectorAll<HTMLElement>('body *')) {
      if (hide && getComputedStyle(element).position === 'fixed') {
        element.dataset.demoCrHidden = '';
      } else if (!hide) {
        delete element.dataset.demoCrHidden;
      }
    }
  }, isHidden);
}
