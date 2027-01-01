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
const WARNING = 'does not stand out';

/** The first frame of the exported video. */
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
  return { corner: at(4, 4), right: at(WIDTH - 5, HEIGHT / 2), blockPixels };
}

async function capture(page: Page, path: string) {
  await page.goto('/');
  await page.getByLabel('Website link').fill(site.url + path);
  await page.getByRole('button', { name: 'Capture', exact: true }).click();
  await page.getByRole('button', { name: /^Top-left/ }).click({ timeout: 60_000 });
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeEnabled();
}

/** Close to the chosen colour: the soft light makes it a little lighter or darker in places. */
function expectNear(colour: number[], chosen: number[]) {
  for (const [i, value] of colour.entries()) {
    expect(Math.abs(value - chosen[i]!), `${colour} near ${chosen}`).toBeLessThan(40);
  }
}

for (const [kind, code, chosen] of [
  ['light', '#dbe7ff', [219, 231, 255]],
  ['middle', '#4f7f6a', [79, 127, 106]],
  ['dark', '#3a1d5f', [58, 29, 95]],
] as const) {
  test(`a ${kind} colour is the background of the video`, async ({ page }, info) => {
    await capture(page, 'black');
    await openGroup(page, 'Look');
    await page.getByRole('radio', { name: 'White' }).check();
    const white = await firstFrame(page);

    await openGroup(page, 'Look');
    await page.getByRole('radio', { name: 'Custom' }).check();
    await page.getByLabel('Colour code').fill(code);
    await expect(page.getByLabel('Pick a colour')).toHaveValue(code);
    await expect(page.getByRole('link', { name: /Download/ })).toBeHidden();
    const frame = await firstFrame(page);
    await info.attach(kind, { body: await page.screenshot(), contentType: 'image/png' });

    expectNear(frame.corner, [...chosen]);
    expectNear(frame.right, [...chosen]);
    // The website keeps its own colours.
    expect(Math.abs(frame.blockPixels - white.blockPixels)).toBeLessThan(white.blockPixels * 0.02);
  });
}

test('a colour close to the page is warned about and still used', async ({ page }) => {
  await capture(page, 'black');
  await openGroup(page, 'Look');
  await page.getByRole('radio', { name: 'Custom' }).check();
  const picker = page.getByLabel('Pick a colour');
  await picker.fill('#ffffff');
  await expect(page.getByLabel('Colour code')).toHaveValue('#ffffff');
  await expect(page.getByText(WARNING)).toBeHidden();

  await page.getByLabel('Colour code').fill('#16181c');
  await expect(page.getByText(WARNING)).toBeVisible();
  const frame = await firstFrame(page);
  expectNear(frame.corner, [22, 24, 28]);

  await openGroup(page, 'Look');
  await page.getByRole('radio', { name: 'Dark' }).check();
  await expect(page.getByText(WARNING)).toBeHidden();
});
