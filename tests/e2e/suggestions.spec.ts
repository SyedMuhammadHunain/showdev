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

/** Points where a Top-left shot starts with bare background: a corner and the right side. */
const BARE = [
  [16, 16],
  [1900, 540],
] as const;

function luminance(rgb: readonly number[]): number {
  const [r, g, b] = rgb.map((value) => {
    const c = value / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrast(a: readonly number[], b: readonly number[]): number {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (light! + 0.05) / (dark! + 0.05);
}

async function previewColours(page: Page): Promise<number[][]> {
  return page.locator('.stage canvas').evaluate(
    (canvas: HTMLCanvasElement, points) => {
      const pen = new OffscreenCanvas(canvas.width, canvas.height).getContext('2d')!;
      pen.drawImage(canvas, 0, 0);
      return points.map(([x, y]) => [...pen.getImageData(x!, y!, 1, 1).data.slice(0, 3)]);
    },
    BARE,
  );
}

async function exportedColours(page: Page): Promise<number[][]> {
  const { stdout } = spawnSync(
    'ffmpeg',
    [
      '-loglevel', 'error', '-i', '-', '-frames:v', '1',
      '-vf', 'scale=in_color_matrix=bt709,format=rgb24', '-f', 'rawvideo', '-',
    ],
    { input: await exportMp4(page), maxBuffer: 1024 ** 3 },
  );
  return BARE.map(([x, y]) => [...stdout.subarray((y * 1920 + x) * 3).subarray(0, 3)]);
}

for (const [theme, edge, hue] of [
  ['blue', [255, 255, 255], /blue/],
  ['orange', [255, 250, 245], /orange|brown/],
  ['grey', [244, 244, 245], /Charcoal|Slate|Graphite|Taupe/],
  ['night', [11, 16, 32], /orange/],
] as const) {
  test(`a ${theme} website is offered backgrounds of its own`, async ({ page }) => {
    await page.goto('/');
    await page.getByLabel('Website link').fill(`${site.url}theme-${theme}`);
    await page.getByRole('button', { name: 'Capture', exact: true }).click();
    await page.getByRole('button', { name: /^Top-left/ }).click({ timeout: 60_000 });
    await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeEnabled();

    // White or Dark is still what is used at first.
    const picked = edge[0] > 128 ? 'Dark' : 'White';
    await openGroup(page, 'Look');
    await expect(page.getByRole('radio', { name: picked })).toBeChecked();

    const all = page.getByRole('group', { name: 'Background' }).getByRole('radio');
    const names = await page.locator('.swatch').allInnerTexts();
    expect(names.slice(-3)).toEqual(['White', 'Dark', 'Custom']);
    const offered = names.slice(0, -3);
    expect(offered.length).toBeGreaterThanOrEqual(4);
    expect(offered.length).toBeLessThanOrEqual(5);
    expect(offered.filter((name) => hue.test(name)).length).toBeGreaterThanOrEqual(3);

    for (const [i, name] of offered.entries()) {
      await all.nth(i).check();
      for (const colour of await previewColours(page)) {
        expect(contrast(colour, edge), `${name} ${colour}`).toBeGreaterThanOrEqual(3);
      }
    }
    // The video shows what the preview does.
    for (const colour of await exportedColours(page)) {
      expect(contrast(colour, edge), `exported ${colour}`).toBeGreaterThanOrEqual(3);
    }
  });
}
