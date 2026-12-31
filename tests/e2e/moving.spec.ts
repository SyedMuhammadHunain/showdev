import { spawnSync } from 'node:child_process';
import { expect, test, type Page } from '@playwright/test';
import { startFixtureSite } from '../fixture-server.ts';
import { exportMp4 } from './export-mp4.ts';

let site: Awaited<ReturnType<typeof startFixtureSite>>;
test.beforeAll(async () => {
  site = await startFixtureSite();
});
test.afterAll(() => site.stop());

/**
 * Draws the video 20 times a second. For each coloured shape, lists where it is within the black box
 * around it, from 0 to 1. The camera moves box and shape together, so only the page's own
 * animation changes these numbers.
 */
function followShapes(page: Page, seconds: number) {
  return page.evaluate(
    async (input) => {
      // The dev server hands out the same module instance the app uses.
      const { useShowcase } = await import(/* @vite-ignore */ input.store);
      const { handle } = useShowcase.getState();
      const [width, height] = [480, 270];
      const pen = new OffscreenCanvas(width, height).getContext('2d', {
        willReadFrequently: true,
      })!;
      const shapes = {
        canvas: [1, 0, 1],
        css: [0, 1, 0],
        gif: [1, 0, 0],
        video: [0, 0, 1],
      };
      const places: Record<string, number[]> = { canvas: [], css: [], gif: [], video: [] };
      for (let time = 0; time < input.seconds; time += 0.05) {
        await handle.prepare(time);
        handle.renderAt(time);
        pen.drawImage(handle.canvas, 0, 0, width, height);
        const { data } = pen.getImageData(0, 0, width, height);
        for (const [name, colour] of Object.entries(shapes)) {
          let [sumX, sumY, count] = [0, 0, 0];
          for (let i = 0; i < data.length; i += 4) {
            if (!colour.every((on, c) => (on ? data[i + c]! > 170 : data[i + c]! < 90))) continue;
            sumX += (i / 4) % width;
            sumY += Math.floor(i / 4 / width);
            count += 1;
          }
          if (count < 30) continue;
          const x = Math.round(sumX / count);
          const row = Math.round(sumY / count) * width;
          let [left, right] = [x, x];
          // The page around the boxes is grey: all three channels about 51.
          while (left > 0 && Math.min(...data.slice((row + left) * 4, (row + left) * 4 + 3)) < 30) {
            left -= 1;
          }
          while (
            right < width - 1 &&
            Math.min(...data.slice((row + right) * 4, (row + right) * 4 + 3)) < 30
          ) {
            right += 1;
          }
          // Only when the whole box is in view.
          if (left > 0 && right < width - 1) places[name]!.push((x - left) / (right - left));
        }
      }
      return places;
    },
    { seconds, store: '/src/web/store.ts' },
  );
}

/** Draws the start again after the camera was far away, as an export does after a preview. */
function returnsToSameFrame(page: Page): Promise<boolean> {
  return page.evaluate(async (store) => {
    const { useShowcase } = await import(/* @vite-ignore */ store);
    const { handle } = useShowcase.getState();
    const draw = async (seconds: number): Promise<string> => {
      await handle.prepare(seconds);
      handle.renderAt(seconds);
      return handle.canvas.toDataURL();
    };
    await draw(0);
    const start = await draw(0);
    for (let i = 0; i < 5; i += 1) {
      await draw(9);
      if ((await draw(0)) !== start) return false;
    }
    return true;
  }, '/src/web/store.ts');
}

async function exportFrameHashes(page: Page): Promise<string> {
  const { stdout } = spawnSync('ffmpeg', ['-loglevel', 'error', '-i', '-', '-f', 'framemd5', '-'], {
    input: await exportMp4(page),
  });
  return stdout.toString();
}

async function addShot(page: Page, name: RegExp) {
  await page.getByRole('button', { name }).click();
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeEnabled();
}

test('animations of the captured page play, the same way in every export', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await page.getByLabel('Website link').fill(`${site.url}moving.html`);
  const captured = page.waitForResponse('**/api/capture', { timeout: 150_000 });
  await page.getByRole('button', { name: 'Capture', exact: true }).click();
  await expect(page.getByText(/Recording animation \d of 4/)).toBeVisible({ timeout: 60_000 });
  const capture = await (await captured).text();

  // A second tab measures the same capture while this one exports.
  const copy = await context.newPage();
  await copy.route('**/api/capture', (route) =>
    route.fulfill({ contentType: 'application/json', body: capture }),
  );
  await copy.goto('/');
  await copy.getByLabel('Website link').fill(site.url);
  await copy.getByRole('button', { name: 'Capture', exact: true }).click();
  await addShot(copy, /^Top-left/);
  await addShot(copy, /^Bottom-right/);
  await addShot(page, /^Top-left/);

  const [[firstVideo, secondVideo], places] = await Promise.all([
    // One after the other: the server runs a single export at a time.
    exportFrameHashes(page).then(
      async (hashes) => [hashes, await exportFrameHashes(page)] as const,
    ),
    followShapes(copy, 9),
  ]);
  expect(firstVideo.split('\n').length).toBeGreaterThan(100);
  expect(firstVideo === secondVideo).toBe(true);
  expect(await returnsToSameFrame(copy), 'first frame after the preview was at the end').toBe(true);
  for (const [name, seen] of Object.entries(places)) {
    expect(seen.length, `${name} was in view`).toBeGreaterThan(2);
    // The camera flies past some shapes in 0.15 s. A still one would change by about 0.01.
    expect(Math.max(...seen) - Math.min(...seen), `${name} moved: ${seen}`).toBeGreaterThan(0.04);
  }
});
