import { spawnSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { startFixtureSite } from '../fixture-server.ts';
import { exportMp4 } from './export-mp4.ts';
import { openGroup } from './panel-steps.ts';

let site: Awaited<ReturnType<typeof startFixtureSite>>;
test.beforeAll(async () => {
  site = await startFixtureSite();
});
test.afterAll(() => site.stop());

/** Counts the bytes of every texture WebGL holds, and the most it ever held at once. */
function countTextureBytes() {
  const sizes = new Map<WebGLTexture, number>();
  const bound = new Map<number, WebGLTexture | null>();
  const memory = { now: 0, peak: 0 };
  Object.assign(window, { textureMemory: memory });
  let unit = 0;
  const gl = WebGL2RenderingContext.prototype;
  const { activeTexture, bindTexture, texStorage2D, deleteTexture } = gl;
  gl.activeTexture = function (next) {
    unit = next;
    activeTexture.call(this, next);
  };
  gl.bindTexture = function (target, texture) {
    bound.set(unit, texture);
    bindTexture.call(this, target, texture);
  };
  gl.texStorage2D = function (target, levels, format, width, height) {
    let bytes = 0;
    for (let level = 0; level < levels; level += 1) {
      bytes += Math.max(1, width >> level) * Math.max(1, height >> level) * 4;
    }
    const texture = bound.get(unit);
    if (texture) {
      memory.now += bytes - (sizes.get(texture) ?? 0);
      memory.peak = Math.max(memory.peak, memory.now);
      sizes.set(texture, bytes);
    }
    texStorage2D.call(this, target, levels, format, width, height);
  };
  gl.deleteTexture = function (texture) {
    if (texture) memory.now -= sizes.get(texture) ?? 0;
    if (texture) sizes.delete(texture);
    deleteTexture.call(this, texture);
  };
}

/**
 * Films six copies of the captured page, each with its own textures, and plays them from end to
 * end. Also draws some moments again after the camera was far away.
 */
function playSixPages(page: Page) {
  return page.evaluate(async (store) => {
    // The dev server hands out the same module instance the app uses.
    const { useShowcase } = await import(/* @vite-ignore */ store);
    const [captured] = useShowcase.getState().pages;
    const pages = Array.from({ length: 6 }, (_, i) => ({ ...captured, id: `page-${i}` }));
    const shots = [0, 5, 2].map((i, n) => ({
      id: `shot-${n}`,
      templateId: n === 1 ? 'bottom-right' : 'top-left',
      pageId: `page-${i}`,
    }));
    useShowcase.setState({ pages, shots, handle: null });
    while (!useShowcase.getState().handle) await new Promise((done) => setTimeout(done, 100));
    const { handle } = useShowcase.getState();
    const memory = (window as unknown as { textureMemory: { now: number; peak: number } })
      .textureMemory;
    const overviews = memory.now;
    const draw = async (seconds: number): Promise<string> => {
      await handle.prepare(seconds);
      handle.renderAt(seconds);
      return handle.canvas.toDataURL();
    };
    // The second and third are in the middle of the dissolves.
    const moments = [1, 3.6, 6.8, 8];
    const first: string[] = [];
    for (const seconds of moments) first.push(await draw(seconds));
    for (let seconds = 0; seconds < 13; seconds += 0.2) await draw(seconds);
    const again: string[] = [];
    for (const seconds of moments) again.push(await draw(seconds));
    return {
      overviews,
      peak: memory.peak,
      isRepeatable: first.every((frame, i) => frame === again[i]),
    };
  }, '/src/web/store.ts');
}

test('six tall pages fit in GPU memory and draw the same way every time', async ({ page }) => {
  await page.addInitScript(countTextureBytes);
  await page.goto('/');
  await page.getByLabel('Website link').fill(`${site.url}endless`);
  await page.getByRole('button', { name: 'Capture', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Top-left/ })).toBeEnabled({ timeout: 60_000 });

  const { overviews, peak, isRepeatable } = await playSixPages(page);
  const megabytes = (bytes: number) => Math.round(bytes / 1024 / 1024);
  console.log(
    `GPU textures for six 30,000px pages: ${megabytes(overviews)} MB of small copies, ` +
      `${megabytes(peak)} MB at the most`,
  );
  expect(isRepeatable).toBe(true);
  expect(megabytes(overviews)).toBeLessThan(450);
  // All six at full size would be several gigabytes.
  expect(megabytes(peak)).toBeLessThan(1600);
});

/** Fraction of the frame at `seconds` whose colour is near `colour`, give or take the shading. */
function share(file: string, seconds: number, isColour: (r: number, g: number, b: number) => boolean) {
  const { stdout } = spawnSync('ffmpeg', [
    '-loglevel', 'error', '-ss', String(seconds), '-i', file, '-frames:v', '1',
    '-vf', 'scale=192:108:in_color_matrix=bt709,format=rgb24', '-f', 'rawvideo', '-',
  ]);
  let hits = 0;
  for (let i = 0; i < stdout.length; i += 3) {
    if (isColour(stdout[i]!, stdout[i + 1]!, stdout[i + 2]!)) hits += 1;
  }
  return hits / (stdout.length / 3);
}

const isRed = (r: number, _: number, b: number) => r > 180 && b < 40;
const isBlue = (r: number, g: number, b: number) => r < 40 && g > 40 && g < 90 && b > 180;

test('two pages in one video', async ({ page }, info) => {
  await page.goto('/');
  await page.getByLabel('Website link').fill(site.url);
  await page.getByRole('button', { name: 'Capture', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Top-left/ })).toBeEnabled({ timeout: 60_000 });
  await openGroup(page, 'Look');
  await page.getByRole('radio', { name: 'White' }).check();

  await openGroup(page, 'Pages');
  const add = page.getByRole('button', { name: 'Add page' });
  await page.getByLabel('Add page').fill('/nope');
  await add.click();
  await expect(page.getByText('answered with an error (404)')).toBeVisible({ timeout: 60_000 });
  await page.getByLabel('Add page').fill('/pricing');
  await add.click();
  const picker = page.getByLabel('Page for new shots');
  await openGroup(page, 'Shots');
  await expect(picker).toBeVisible({ timeout: 60_000 });
  // The user's choice outlives the new page.
  await openGroup(page, 'Look');
  await expect(page.getByRole('radio', { name: 'White' })).toBeChecked();
  await openGroup(page, 'Shots');

  await picker.selectOption({ label: 'Fixture site' });
  await page.getByRole('button', { name: /^Top-left/ }).click();
  await page.getByRole('button', { name: /^Top-left/ }).click();
  await page.getByLabel('Page for shot 2, Top-left start').selectOption({ label: 'Pricing' });
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeEnabled();

  const file = info.outputPath('pages.mp4');
  await writeFile(file, await exportMp4(page));
  expect(share(file, 0.5, isRed)).toBeGreaterThan(0.3);
  expect(share(file, 0.5, isBlue)).toBeLessThan(0.05);
  // The last shot is on the second page.
  expect(share(file, 6.5, isBlue)).toBeGreaterThan(0.3);
  expect(share(file, 6.5, isRed)).toBeLessThan(0.05);

  await openGroup(page, 'Pages');
  await page.getByRole('button', { name: 'Remove page Pricing' }).click();
  await expect(page.locator('.shot')).toHaveCount(1);
  await openGroup(page, 'Shots');
  await expect(picker).toBeHidden();
});

test('the pages of a website are listed, and a broken one does not stop the rest', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByLabel('Website link').fill(`${site.url}hub`);
  await page.getByRole('button', { name: 'Capture', exact: true }).click();

  const list = page.getByRole('group', { name: 'Pages to capture' });
  await expect(list.getByRole('checkbox')).toHaveCount(6, { timeout: 60_000 });
  await expect(list.getByRole('checkbox', { checked: true })).toHaveCount(4);
  for (const name of [/About us/, /Blog/]) await list.getByRole('checkbox', { name }).uncheck();
  await list.getByRole('checkbox', { name: /Careers/ }).check();
  await page.getByRole('button', { name: 'Capture 3 pages' }).click();

  await expect(page.getByText(/Page 2 of 3/)).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(/Could not capture Careers: .*404/)).toBeVisible({ timeout: 90_000 });
  await expect(page.locator('.pages li')).toContainText(['Hub', 'Pricing']);
  await page.getByRole('button', { name: /^Top-left/ }).click();
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeEnabled();
});
