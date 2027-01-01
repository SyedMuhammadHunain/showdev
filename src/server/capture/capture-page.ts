import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { errors, type Page } from 'playwright';
import { MAX_PAGE_HEIGHT_CSS_PX } from '../../shared/config.ts';
import type { CapturedPage, CapturedTile } from '../../shared/types.ts';
import { CaptureError } from './errors.ts';
import { launchBrowser } from './launch-browser.ts';
import { openWithRetry } from './open-with-retry.ts';
import { advanceFrame, freeze, splitAnimatedImages } from './page-clock.ts';
import {
  loadLazyContent,
  measureHeight,
  setFixedElementsHidden,
  unstickElements,
} from './prepare-page.ts';
import { captureProgress } from './progress.ts';
import { recordMoving } from './record-moving.ts';

const VIEWPORT = { width: 1440, height: 900 };
const SCALE = 2;
const MAX_TILE_HEIGHT_PX = 4096;
const LOAD_TIMEOUT_MS = 10_000;
const IDLE_TIMEOUT_MS = 3_000;
const TOTAL_TIMEOUT_MS = 300_000;

/**
 * Screenshots the page at `url` into `directory` as tiles, and records what moves on it.
 * Only opens and scrolls the site.
 */
export async function capturePage(
  url: string,
  id: string,
  directory: string,
): Promise<CapturedPage> {
  const browser = await launchBrowser();
  // page.evaluate has no timeout of its own, so a frozen page is stopped by closing the browser.
  let timedOut = false;
  const watchdog = setTimeout(() => {
    timedOut = true;
    void browser.close().catch(() => {});
  }, TOTAL_TIMEOUT_MS);

  try {
    const context = await browser.newContext({
      viewport: VIEWPORT,
      deviceScaleFactor: SCALE,
      // Lets a site with a strict content policy show the split frames of its own GIFs.
      bypassCSP: true,
      acceptDownloads: false,
    });
    const page = await context.newPage();
    const animatedImageUrls: string[] = [];
    page.on('response', (response) => {
      const type = response.headers()['content-type'] ?? '';
      if (/^image\/(gif|webp|apng)/.test(type)) animatedImageUrls.push(response.url());
    });
    // A picture taller than the screen briefly resizes the page. Sites answer by wiping their canvas,
    // and with time stopped they would not draw it again. Runs before the site adds its listeners.
    await page.addInitScript(() => {
      window.addEventListener('resize', (event) => event.stopImmediatePropagation(), true);
    });
    await page.clock.install();
    captureProgress.set('Opening the website');
    await openPage(page, url);
    captureProgress.set('Scrolling through the page');
    const reachedEnd = await loadLazyContent(page, MAX_PAGE_HEIGHT_CSS_PX);
    const isTruncated = !reachedEnd || (await measureHeight(page)) > MAX_PAGE_HEIGHT_CSS_PX;
    const title = (await page.title()).trim() || new URL(url).hostname;
    await splitAnimatedImages(page, animatedImageUrls);
    await freeze(page);
    captureProgress.set('Taking the screenshot');
    const tiles = await takeTiles(page, id, directory);
    const heightPx = tiles.reduce((total, tile) => total + tile.heightPx, 0);
    const moving = await recordMoving({
      page,
      lab: await (await browser.newContext()).newPage(),
      directory,
      viewport: VIEWPORT,
      scale: SCALE,
      pageHeightCssPx: heightPx / SCALE,
    }).catch((error: unknown) => {
      if (timedOut) throw error;
      // The still page is worth keeping even when its animations are not.
      console.error('Animations were not recorded:', error);
      return { regions: [], skippedRegionCount: 1 };
    });
    return {
      id,
      sourceUrl: url,
      title,
      widthPx: tiles[0]?.widthPx ?? 0,
      heightPx,
      isTruncated,
      ...moving,
      tiles,
    };
  } catch (error) {
    if (timedOut) throw tooSlow(error);
    throw error;
  } finally {
    clearTimeout(watchdog);
    captureProgress.set('');
    await browser.close();
  }
}

async function openPage(page: Page, url: string): Promise<void> {
  let response;
  try {
    response = await openWithRetry(
      (timeout) => page.goto(url, { waitUntil: 'domcontentloaded', timeout }),
      () => captureProgress.set('Could not connect. Trying again'),
    );
  } catch (error) {
    if (error instanceof CaptureError) throw error;
    if (error instanceof errors.TimeoutError) throw tooSlow(error);
    if (error instanceof Error && error.message.includes('Download is starting')) {
      throw notAPage('That link downloads a file instead of showing a web page.', error);
    }
    throw new CaptureError(
      'UNREACHABLE',
      'The website could not be reached. Check the link and that the site is running.',
      error,
    );
  }

  if (response) {
    if (response.status() >= 400) {
      throw notAPage(`The website answered with an error (${response.status()}). Check the link.`);
    }
    const type = response.headers()['content-type'];
    if (type && !/text\/html|application\/xhtml\+xml/i.test(type)) {
      throw notAPage('That link is a file, not a web page.');
    }
  }

  // Some sites never stop loading (ads, live data), so neither wait is allowed to fail.
  await page.waitForLoadState('load', { timeout: LOAD_TIMEOUT_MS }).catch(() => {});
  await page.waitForLoadState('networkidle', { timeout: IDLE_TIMEOUT_MS }).catch(() => {});
}

async function takeTiles(page: Page, id: string, directory: string): Promise<CapturedTile[]> {
  await unstickElements(page);
  const pageHeight = Math.min(await measureHeight(page), MAX_PAGE_HEIGHT_CSS_PX);
  const tileHeight = MAX_TILE_HEIGHT_PX / SCALE;
  const tiles: CapturedTile[] = [];
  let topPx = 0;

  // One clipped capture per tile: a single very tall screenshot exceeds Chrome's texture limit.
  for (let y = 0; y < pageHeight; ) {
    if (tiles.length === 1) await setFixedElementsHidden(page, true);
    // The first screen is taken as it is, without any resizing: it matters most.
    const isFirst = tiles.length === 0;
    const height = Math.min(isFirst ? VIEWPORT.height : tileHeight, pageHeight - y);
    const png = await page.screenshot({
      fullPage: !isFirst,
      clip: { x: 0, y, width: VIEWPORT.width, height },
    });
    // Redraws canvases that watch their size in some other way.
    await advanceFrame(page);
    // Sizes come from the PNG header so the numbers always match the real image.
    const widthPx = png.readUInt32BE(16);
    const heightPx = png.readUInt32BE(20);
    const name = `tile-${tiles.length}.png`;
    await writeFile(path.join(directory, name), png);
    tiles.push({ url: `/api/captures/${id}/${name}`, topPx, widthPx, heightPx });
    topPx += heightPx;
    y += height;
    // A shorter tile means the page shrank while being captured, so this is its end.
    if (heightPx < height * SCALE) break;
  }
  return tiles;
}

function tooSlow(cause: unknown): CaptureError {
  return new CaptureError(
    'TIMEOUT',
    'The website took too long to respond. Please try again.',
    cause,
  );
}

function notAPage(message: string, cause?: unknown): CaptureError {
  return new CaptureError('NOT_A_PAGE', message, cause);
}
