import { spawnSync } from 'node:child_process';
import { expect, test, type Page } from '@playwright/test';
import { startFixtureSite } from '../fixture-server.ts';
import { exportMp4 } from './export-mp4.ts';
import { openGroup } from './panel-steps.ts';

let site: Awaited<ReturnType<typeof startFixtureSite>>;
test.beforeAll(async () => {
  site = await startFixtureSite();
});
test.afterAll(() => site.stop());

const [WIDTH, HEIGHT] = [480, 270];

/** First frame of a Top-left shot: page in the middle, background in the corner and on the right. */
async function firstFrame(page: Page) {
  const { stdout } = spawnSync(
    'ffmpeg',
    [
      '-loglevel', 'error', '-i', '-', '-frames:v', '1',
      '-vf', `scale=${WIDTH}:${HEIGHT}:in_color_matrix=bt709,format=rgb24`, '-f', 'rawvideo', '-',
    ],
    { input: await exportMp4(page) },
  );
  const at = (x: number, y: number) => [...stdout.subarray((y * WIDTH + x) * 3).subarray(0, 3)];
  let blockPixels = 0;
  for (let i = 0; i < stdout.length; i += 3) {
    const isBlock = [200, 100, 50].every((value, c) => Math.abs(stdout[i + c]! - value) <= 6);
    if (isBlock) blockPixels += 1;
  }
  return { background: [at(4, 4), at(WIDTH - 5, HEIGHT / 2 - 1)], edge: at(75, 75), blockPixels };
}

function luminance(rgb: number[]): number {
  const [r, g, b] = rgb.map((value) => {
    const c = value / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrast(a: number[], b: number[]): number {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (light! + 0.05) / (dark! + 0.05);
}

async function capture(page: Page, path: string) {
  await page.goto('/');
  await page.getByLabel('Website link').fill(site.url + path);
  await page.getByRole('button', { name: 'Capture', exact: true }).click();
  await page.getByRole('button', { name: /^Top-left/ }).click({ timeout: 60_000 });
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeEnabled();
}

test('switching the background changes the video but not the website', async ({ page }) => {
  await capture(page, 'black');
  await openGroup(page, 'Look');
  await page.getByRole('radio', { name: 'White' }).check();
  const white = await firstFrame(page);
  await openGroup(page, 'Look');
  await page.getByRole('radio', { name: 'Dark' }).check();
  // The finished video showed the other background.
  await expect(page.getByRole('link', { name: /Download/ })).toBeHidden();
  const dark = await firstFrame(page);

  for (const colour of white.background) expect(Math.min(...colour)).toBeGreaterThan(205);
  for (const colour of dark.background) expect(Math.max(...colour)).toBeLessThan(110);
  expect(white.blockPixels).toBeGreaterThan(1_000);
  expect(Math.abs(white.blockPixels - dark.blockPixels)).toBeLessThan(white.blockPixels * 0.02);
});

for (const [path, pick] of [['black', 'White'], ['white', 'Dark']] as const) {
  test(`a ${path} website gets the ${pick} background by itself`, async ({ page }) => {
    await capture(page, path);
    await openGroup(page, 'Look');
    await expect(page.getByRole('radio', { name: pick })).toBeChecked();
    const frame = await firstFrame(page);
    for (const colour of frame.background) {
      expect(contrast(colour, frame.edge)).toBeGreaterThanOrEqual(3);
    }
  });
}
