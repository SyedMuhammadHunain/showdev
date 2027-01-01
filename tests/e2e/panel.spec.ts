import { expect, test, type Locator, type Page } from '@playwright/test';
import { startFixtureSite } from '../fixture-server.ts';
import { inTurn } from './export-mp4.ts';
import { groupHeader as group, type GroupName } from './panel-steps.ts';

let site: Awaited<ReturnType<typeof startFixtureSite>>;
test.beforeAll(async () => {
  site = await startFixtureSite();
});
test.afterAll(() => site.stop());

/** Presses Tab until `target` has the focus, as someone without a mouse would. */
async function tabTo(page: Page, target: Locator) {
  for (let presses = 0; presses < 80; presses += 1) {
    if (await target.evaluate((element) => element === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  await expect(target).toBeFocused();
}

async function capture(page: Page, path = '') {
  await page.goto('/');
  await page.getByLabel('Website link').fill(site.url + path);
  await page.getByRole('button', { name: 'Capture', exact: true }).click();
  await expect(group(page, 'Shots')).toHaveAttribute('aria-expanded', 'true', { timeout: 60_000 });
}

test('a pasted link becomes a video with the keyboard alone', async ({ page }) => {
  await page.goto('/');
  await tabTo(page, page.getByLabel('Website link'));
  await page.keyboard.insertText(site.url);
  await page.keyboard.press('Enter');
  // The form is gone, and the focus is not lost with it.
  await expect(group(page, 'Shots')).toBeFocused({ timeout: 60_000 });
  await tabTo(page, page.getByRole('button', { name: /^Top-left/ }));
  await page.keyboard.press('Enter');
  await tabTo(page, group(page, 'Export'));
  await page.keyboard.press('Enter');
  await expect(group(page, 'Shots')).toHaveAttribute('aria-expanded', 'false');
  const start = page.getByRole('button', { name: 'Export MP4' });
  await expect(start).toBeEnabled();
  await tabTo(page, start);

  await inTurn(async () => {
    await page.keyboard.press('Enter');
    const progress = page.getByLabel('Export progress');
    await expect(progress).toBeVisible();
    // Another group, while the video is still being made.
    await group(page, 'Look').focus();
    await page.keyboard.press('Enter');
    await expect(start).toBeHidden();
    await expect(progress).toBeVisible();
    await expect(group(page, 'Export')).toContainText(/Exporting \d+%|Video ready/);
    const link = page.getByRole('link', { name: 'Download MP4' });
    await expect(link).toBeVisible({ timeout: 90_000 });
    const downloading = page.waitForEvent('download');
    await tabTo(page, link);
    await page.keyboard.press('Enter');
    expect((await downloading).suggestedFilename()).toMatch(/\.mp4$/);
  });
});

test('one group is open at a time, and a closed one says its state', async ({ page }) => {
  await capture(page);
  const states = { Pages: '1 page', Shots: 'No shots', Look: /Dark|White/, Export: 'Needs a shot' };
  for (const [name, state] of Object.entries(states) as [GroupName, string | RegExp][]) {
    await expect(group(page, name)).toContainText(state);
    await expect(group(page, name)).toHaveAttribute('aria-expanded', String(name === 'Shots'));
    const body = await group(page, name).getAttribute('aria-controls');
    await expect(page.locator(`#${body}`)).toBeVisible({ visible: name === 'Shots' });
  }
  const canvas = await page.locator('.stage canvas').elementHandle();
  await page.getByRole('button', { name: /^Top-left/ }).click();
  await group(page, 'Look').click();
  await expect(group(page, 'Shots')).toHaveAttribute('aria-expanded', 'false');
  await expect(group(page, 'Shots')).toContainText('1 shot');
  await expect(group(page, 'Export')).toContainText('Ready');
  // The preview stays as it was.
  expect(await canvas!.evaluate((element) => element.isConnected)).toBe(true);
});

test('a page being added shows its progress with Pages closed', async ({ page }) => {
  await capture(page);
  let arrive = () => {};
  const held = new Promise<void>((done) => (arrive = done));
  await page.route('**/api/capture', async (route) => {
    await held;
    await route.continue();
  });
  await group(page, 'Pages').click();
  await page.getByLabel('Add page').fill('/pricing');
  await page.getByRole('button', { name: 'Add page' }).click();
  await group(page, 'Look').click();
  await expect(group(page, 'Pages')).toContainText('Adding a page');
  await expect(page.getByRole('progressbar', { name: 'Page progress' })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'Capturing the page.' })).toBeVisible();
  arrive();
  await expect(group(page, 'Pages')).toContainText('2 pages', { timeout: 60_000 });

  // Removing it keeps the focus in the panel.
  await group(page, 'Pages').click();
  await page.getByRole('button', { name: 'Remove page Pricing' }).press('Enter');
  await expect(group(page, 'Pages')).toBeFocused();
});

for (const [width, height] of [
  [1280, 720],
  [1536, 690],
] as const) {
  test(`preview, Play and twelve shots fit a ${width}x${height} window`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await capture(page, 'endless');
    const template = page.getByRole('button', { name: /^Top-left/ });
    for (let i = 0; i < 12; i += 1) await template.click();
    await expect(page.locator('.shot')).toHaveCount(12);
    for (const part of ['.stage', '.play-button', '.timeline']) {
      const box = (await page.locator(part).boundingBox())!;
      expect(box.y + box.height, part).toBeLessThanOrEqual(height);
    }
    const size = await page.evaluate(() => {
      const { scrollWidth, scrollHeight } = document.documentElement;
      return { scrollWidth, scrollHeight };
    });
    expect(size).toEqual({ scrollWidth: width, scrollHeight: height });

    const remove = page.getByRole('button', { name: /^Remove shot 12/ });
    await remove.press('Enter');
    await expect(page.getByRole('heading', { name: 'Timeline' })).toBeFocused();
  });
}

test('a narrow window stacks without sideways scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await capture(page);
  await page.getByRole('button', { name: /^Top-left/ }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});
