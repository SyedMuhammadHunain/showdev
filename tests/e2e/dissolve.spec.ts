import { spawnSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { startFixtureSite } from '../fixture-server.ts';
import { exportMp4 } from './export-mp4.ts';
import { openGroup } from './panel-steps.ts';

let site: Awaited<ReturnType<typeof startFixtureSite>>;
test.beforeAll(async () => {
  site = await startFixtureSite();
});
test.afterAll(() => site.stop());

const [WIDTH, HEIGHT] = [480, 270];

/** Every frame of the video, small. */
function framesOf(video: Buffer): Buffer[] {
  const { stdout } = spawnSync(
    'ffmpeg',
    [
      '-loglevel', 'error', '-i', '-',
      '-vf', `scale=${WIDTH}:${HEIGHT}:in_color_matrix=bt709,format=rgb24`, '-f', 'rawvideo', '-',
    ],
    { input: video, maxBuffer: 1024 ** 3 },
  );
  const size = WIDTH * HEIGHT * 3;
  return Array.from({ length: stdout.length / size }, (_, i) =>
    stdout.subarray(i * size, (i + 1) * size),
  );
}

/** How different two pictures are on average, in colour levels. */
function difference(a: Buffer, b: Buffer): number {
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) sum += Math.abs(a[i]! - b[i]!);
  return sum / a.length;
}

/** The share of the frame that is not bare White backdrop: the blue, orange and red of the pages. */
function pageShare(frame: Buffer): number {
  let hits = 0;
  for (let i = 0; i < frame.length; i += 3) {
    const [r, g, b] = [frame[i]!, frame[i + 1]!, frame[i + 2]!];
    if (Math.max(r, g, b) - Math.min(r, g, b) > 40) hits += 1;
  }
  return hits / (frame.length / 3);
}

test('the backdrop stays as it is, to the last level, through a dissolve', async ({ page }) => {
  await page.goto('/');
  // No screen point is clear of both pages in every frame of a real dissolve, so this one runs
  // with no page loaded: everything drawn is backdrop, and goes through the same blend.
  const changed = await page.evaluate(async (path) => {
    const { createShowcaseRig } = await import(/* @vite-ignore */ path);
    const pages = ['a', 'b'].map((id) => ({ id, widthPx: 2880, heightPx: 1800 }));
    const shots = pages.map(({ id }) => ({ id, templateId: 'top-left', pageId: id }));
    const rig = createShowcaseRig(document.createElement('div'), pages, shots);
    const pen = new OffscreenCanvas(1920, 1080).getContext('2d', { willReadFrequently: true })!;
    const differing: string[] = [];
    for (const background of ['white', 'dark', '#4f7f6a']) {
      rig.setBackground(background);
      const draw = (frame: number) => {
        rig.renderAt(frame / 30);
        pen.drawImage(rig.canvas, 0, 0);
        return new Uint32Array(pen.getImageData(0, 0, 1920, 1080).data.buffer);
      };
      const alone = draw(95);
      for (let frame = 96; frame <= 120; frame += 1) {
        const pixels = draw(frame);
        if (pixels.some((value, i) => value !== alone[i])) differing.push(`${background} ${frame}`);
      }
    }
    rig.dispose();
    return differing;
  }, '/src/web/scene/showcase-rig.tsx');
  expect(changed).toEqual([]);
});

test('a very tall page dissolves into a very short one', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Website link').fill(`${site.url}tall`);
  await page.getByRole('button', { name: 'Capture', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Top-left/ })).toBeEnabled({ timeout: 60_000 });
  await openGroup(page, 'Look');
  await page.getByRole('radio', { name: 'White' }).check();
  await openGroup(page, 'Shots');
  await page.getByRole('button', { name: /^Top-left/ }).click();
  await openGroup(page, 'Pages');
  await page.getByLabel('Add page').fill('/short');
  await page.getByRole('button', { name: 'Add page' }).click();
  await openGroup(page, 'Shots');
  await expect(page.getByLabel('Page for new shots')).toBeVisible({ timeout: 60_000 });
  await page.getByRole('button', { name: /^Straight on/ }).click();
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeEnabled();
  // Two 4-second shots that overlap by 0.8.
  await expect(page.getByText('Total 7.2s')).toBeVisible();

  const video = await exportMp4(page);
  const frames = framesOf(video);
  expect(frames).toHaveLength(216);
  // Frames 96 to 119 are the dissolve; one either side is a shot alone.
  const [before, after] = [95, 120];
  const whole = difference(frames[before]!, frames[after]!);
  for (let i = before; i <= after; i += 1) {
    expect(pageShare(frames[i]!), `a page in frame ${i}`).toBeGreaterThan(0.25);
  }
  for (let i = before - 5; i < after + 5; i += 1) {
    expect(difference(frames[i]!, frames[i + 1]!), `frame ${i} to ${i + 1}`).toBeLessThan(whole * 0.2);
  }

  // A second export gives the same frames.
  const again = framesOf(await exportMp4(page));
  expect(again.every((frame, i) => frame.equals(frames[i]!))).toBe(true);
});
