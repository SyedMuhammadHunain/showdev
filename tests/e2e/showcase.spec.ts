import { spawnSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { startFixtureSite } from '../fixture-server.ts';
import { exportMp4 } from './export-mp4.ts';
import { openGroup } from './panel-steps.ts';

let site: Awaited<ReturnType<typeof startFixtureSite>>;
test.beforeAll(async () => {
  site = await startFixtureSite();
});
test.afterAll(() => site.stop());

test('link to a two-shot MP4', async ({ page }, info) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });

  await page.goto('/');
  await page.getByLabel('Website link').fill(site.url);
  await page.getByRole('button', { name: 'Capture', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Top-left/ })).toBeVisible({ timeout: 60_000 });
  await openGroup(page, 'Pages');
  for (const width of [1440, 900]) {
    await page.setViewportSize({ width, height: 900 });
    const button = await page.getByRole('button', { name: 'Capture', exact: true }).boundingBox();
    expect(button!.x + button!.width, `Capture button fits at ${width}px`).toBeLessThanOrEqual(width);
  }
  await openGroup(page, 'Shots');
  await page.getByRole('button', { name: /^Top-left/ }).click();
  await page.getByRole('button', { name: /^Bottom-right/ }).click();
  await expect(page.locator('.shot select')).toHaveCount(0);
  // 4s + a 2s flight from the top of a 10,000px page to its bottom + 4s.
  await expect(page.getByText('Total 10s')).toBeVisible();

  const play = page.getByRole('button', { name: 'Play', exact: true });
  await expect(play).toBeEnabled();

  // 'high-performance' (R3F's default) shows and exports black in Chrome with Vulkan enabled on
  // some Linux GPUs, although WebGL itself reports no error.
  const powerPreference = await page
    .locator('.stage canvas')
    .evaluate((canvas: HTMLCanvasElement) =>
      canvas.getContext('webgl2')?.getContextAttributes()?.powerPreference,
    );
  expect(powerPreference).toBe('default');
  await play.click();
  await expect(page.locator('.shot.is-active')).toContainText('Top-left');
  await page.getByRole('button', { name: 'Pause' }).click();

  const startedAt = Date.now();
  const file = info.outputPath('video.mp4');
  const downloading = page.waitForEvent('download', { timeout: 150_000 });
  await writeFile(file, await exportMp4(page));
  await downloading;
  console.log(`10s video exported in ${((Date.now() - startedAt) / 1000).toFixed(1)}s`);

  const probe = spawnSync('ffprobe', ['-loglevel', 'error', '-show_streams', '-of', 'json', file]);
  const { streams } = JSON.parse(probe.stdout.toString()) as { streams: unknown[] };
  expect(streams[0]).toMatchObject({
    codec_name: 'h264', width: 1920, height: 1080, r_frame_rate: '30/1', nb_frames: '301',
  });

  // The fixture's bands are red 200 with no blue; the background never is. A blank video fails here.
  expect(pageShare(file, 0.5)).toBeGreaterThan(0.3);
  expect(pageShare(file, 5)).toBeGreaterThan(0.3);
  expect(pageShare(file, 9.8)).toBeGreaterThan(0.3);
  // Green rises from 0 in the page's top band to 180 in its last: the flight reached the footer.
  expect(greenOfPage(file, 0.2)).toBeLessThan(30);
  expect(greenOfPage(file, 6.1)).toBeGreaterThan(150);
  expect(problems).toEqual([]);
});

test('a page that never ends says where it was cut', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Website link').fill(`${site.url}endless`);
  await page.getByRole('button', { name: 'Capture', exact: true }).click();
  await expect(page.getByText('only about the first 30,000 pixels')).toBeVisible({ timeout: 60_000 });
});

/** Green level at the centre of the frame. */
function greenOfPage(file: string, seconds: number): number {
  const { stdout } = spawnSync('ffmpeg', [
    '-loglevel', 'error', '-ss', String(seconds), '-i', file, '-frames:v', '1',
    '-vf', 'crop=200:200,scale=1:1,format=rgb24', '-f', 'rawvideo', '-',
  ]);
  return stdout[1]!;
}

/** Fraction of the frame at `seconds` that shows the fixture page. */
function pageShare(file: string, seconds: number): number {
  const { stdout } = spawnSync('ffmpeg', [
    '-loglevel', 'error', '-ss', String(seconds), '-i', file, '-frames:v', '1',
    '-vf', 'scale=192:108,format=rgb24', '-f', 'rawvideo', '-',
  ]);
  let hits = 0;
  for (let i = 0; i < stdout.length; i += 3) {
    if (Math.abs(stdout[i]! - 200) < 20 && stdout[i + 2]! < 25) hits += 1;
  }
  return hits / (stdout.length / 3);
}

test('an unreachable link shows a clear message', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Website link').fill('http://127.0.0.1:1');
  await page.getByRole('button', { name: 'Capture', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('could not be reached');
});
