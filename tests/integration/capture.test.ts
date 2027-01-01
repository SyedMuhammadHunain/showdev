import { spawnSync } from 'node:child_process';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { captureRoutes } from '../../src/server/capture/routes.ts';
import type { ApiErrorBody, CapturedPage, FindPagesResponse } from '../../src/shared/types.ts';
import { startFixtureSite } from '../fixture-server.ts';

let site: Awaited<ReturnType<typeof startFixtureSite>>;
beforeAll(async () => {
  site = await startFixtureSite();
});
afterAll(() => site.stop());

const capture = (url: unknown) =>
  captureRoutes.request('/capture', { method: 'POST', body: JSON.stringify({ url }) });

/** RGB of one pixel, addressed in CSS px on the whole page. */
function pixel(page: CapturedPage, xCss: number, yCss: number): number[] {
  const y = yCss * 2;
  const tile = page.tiles.find((t) => y >= t.topPx && y < t.topPx + t.heightPx)!;
  const file = path.resolve('.demo-cr/captures', page.id, path.basename(tile.url));
  const crop = `crop=1:1:${xCss * 2}:${y - tile.topPx}:exact=1`;
  const result = spawnSync('ffmpeg', [
    '-loglevel', 'error', '-i', file, '-vf', `format=rgb24,${crop}`,
    '-frames:v', '1', '-f', 'rawvideo', '-',
  ]);
  return [...result.stdout];
}

describe('capturing a 10000px tall page', () => {
  let page: CapturedPage;
  beforeAll(async () => {
    const response = await capture(site.url);
    expect(response.status).toBe(200);
    page = (await response.json()) as CapturedPage;
  });

  it('covers the page with gapless tiles', () => {
    expect(page).toMatchObject({ title: 'Fixture site', widthPx: 2880, heightPx: 20_000 });
    let expectedTop = 0;
    for (const tile of page.tiles) {
      expect(tile.topPx).toBe(expectedTop);
      expect(tile.heightPx).toBeLessThanOrEqual(4096);
      expectedTop += tile.heightPx;
    }
    expect(expectedTop).toBe(20_000);
  });

  it('shows the right content at every depth, with nothing blank or repeated', () => {
    const bands = Array.from({ length: 10 }, (_, band) => pixel(page, 1000, band * 1000 + 700));
    expect(bands).toEqual(Array.from({ length: 10 }, (_, band) => [200, band * 20, 0]));
  });

  it('loads lazy images', () => {
    expect(pixel(page, 200, 5200)).toEqual([0, 0, 255]);
  });

  it('shows a fixed header once, at the top', () => {
    expect(pixel(page, 1000, 40)).toEqual([255, 0, 255]);
    expect(pixel(page, 1000, 2048 + 40)).toEqual([200, 40, 0]);
  });

  it('serves its tiles, and nothing outside its folder', async () => {
    const tile = await captureRoutes.request(page.tiles[0]!.url.replace('/api', ''));
    expect(tile.headers.get('content-type')).toBe('image/png');
    const escape = await captureRoutes.request(`/captures/${page.id}/..%2F..%2Fsecret.png`);
    expect(escape.status).toBe(404);
  });
});

describe('very long pages', () => {
  it('captures a 20,000px page down to its footer', async () => {
    const page = (await (await capture(site.url + 'tall')).json()) as CapturedPage;
    expect(page).toMatchObject({ heightPx: 40_000, isTruncated: false });
    expect(pixel(page, 700, 19_700)).toEqual([0, 0, 255]);
    expect(pixel(page, 700, 19_950)).toEqual([0, 255, 0]);
  });

  it('stops at 30,000px on a page that never ends, and says so', async () => {
    const page = (await (await capture(site.url + 'endless')).json()) as CapturedPage;
    expect(page).toMatchObject({ heightPx: 60_000, isTruncated: true });
  });
});

describe('capture errors', () => {
  it.each([
    ['', 400, 'INVALID_URL'],
    ['file:///etc/passwd', 400, 'INVALID_URL'],
    ['http://127.0.0.1:1', 502, 'UNREACHABLE'],
  ])('explains %j', async (url, status, code) => {
    const response = await capture(url);
    const body = (await response.json()) as ApiErrorBody;
    expect(response.status).toBe(status);
    expect(body.error.code).toBe(code);
  });

  it('explains a missing page or a non-page, and leaves no folder behind', async () => {
    const before = await readdir('.demo-cr/captures');
    for (const file of ['nope', 'lazy.svg']) {
      const body = (await (await capture(site.url + file)).json()) as ApiErrorBody;
      expect(body.error.code).toBe('NOT_A_PAGE');
    }
    expect(await readdir('.demo-cr/captures')).toEqual(before);
  });
});

describe('a name that does not exist', () => {
  // .invalid is reserved, so no such website can ever appear.
  it('is retried, then gives the DNS message within 30 seconds', async () => {
    const startedAt = Date.now();
    const response = await capture('https://demo-cr.invalid');
    const body = (await response.json()) as ApiErrorBody;
    expect(body.error).toEqual({
      code: 'UNREACHABLE',
      message: 'Could not find this website. Check the spelling, or your internet connection (DNS).',
    });
    expect(Date.now() - startedAt).toBeGreaterThan(15_000);
    expect(Date.now() - startedAt).toBeLessThan(30_000);
  });
});

describe('finding the pages of a website', () => {
  const find = (url: string) =>
    captureRoutes.request('/pages', { method: 'POST', body: JSON.stringify({ url }) });

  it('lists the pages the entered one links to, menu links first', async () => {
    const response = await find(`${site.url}hub`);
    expect(response.status).toBe(200);
    const { pages } = (await response.json()) as FindPagesResponse;
    expect(pages).toEqual(
      [
        ['hub', 'Hub'],
        ['hub/pricing', 'Pricing'],
        ['hub/about', 'About us'],
        ['hub/blog', 'Blog'],
        ['hub/work', 'Work'],
        ['hub/broken', 'Careers'],
      ].map(([path, name]) => ({ url: site.url + path, name })),
    );
  });

  it('lists only the entered page when there are no others', async () => {
    const { pages } = (await (await find(site.url)).json()) as FindPagesResponse;
    expect(pages).toEqual([{ url: site.url, name: 'Fixture site' }]);
  });

  it('explains a link that cannot be opened', async () => {
    const response = await find(`${site.url}nope`);
    expect(((await response.json()) as ApiErrorBody).error.code).toBe('NOT_A_PAGE');
  });
});
