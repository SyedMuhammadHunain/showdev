import { spawnSync } from 'node:child_process';
import { expect, test, type Page } from '@playwright/test';
import { startFixtureSite } from '../fixture-server.ts';
import { exportMp4 } from './export-mp4.ts';

let site: Awaited<ReturnType<typeof startFixtureSite>>;
test.beforeAll(async () => {
  site = await startFixtureSite();
});
test.afterAll(() => site.stop());

const FPS = 30;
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

const pixel = (frame: Buffer, x: number, y: number) => [
  ...frame.subarray((y * WIDTH + x) * 3, (y * WIDTH + x) * 3 + 3),
];

/** Pixels that are ink on a white card: far darker than the backdrop. */
function darkPixels(frame: Buffer, x0: number, x1: number, y0: number, y1: number): number {
  let count = 0;
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) if (pixel(frame, x, y)[1]! < 110) count += 1;
  }
  return count;
}

/** The middle 80% of the picture holds all of the words, and there are words. */
function expectWords(frame: Buffer): void {
  const all = darkPixels(frame, 0, WIDTH, 0, HEIGHT);
  expect(all).toBeGreaterThan(300);
  expect(darkPixels(frame, WIDTH / 10, (WIDTH * 9) / 10, HEIGHT / 10, (HEIGHT * 9) / 10)).toBe(all);
}

/** No step between two frames is more than a small part of the whole change. */
function expectSmooth(frames: Buffer[], from: number, to: number): void {
  const whole = difference(frames[from]!, frames[to]!);
  for (let i = from; i < to; i += 1) {
    expect(difference(frames[i]!, frames[i + 1]!), `frame ${i} to ${i + 1}`).toBeLessThan(whole * 0.2);
  }
}

async function capture(page: Page) {
  await page.goto('/');
  await page.getByLabel('Website link').fill(site.url);
  await page.getByRole('button', { name: 'Capture', exact: true }).click();
  await page.getByRole('button', { name: /^Top-left/ }).click({ timeout: 60_000 });
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeEnabled();
  await page.getByRole('radio', { name: 'White' }).check();
}

const opening = (page: Page) => page.getByRole('group', { name: 'Opening card' });
const closing = (page: Page) => page.getByRole('group', { name: 'Closing card' });

/** The preview canvas, drawn at these times of the video. */
const draw = (page: Page, times: number[]) =>
  page.evaluate(
    async ({ path, times }) => {
      // The dev server hands out the same module instance the app uses.
      const { useShowcase } = await import(/* @vite-ignore */ path);
      const { handle } = useShowcase.getState();
      const drawn: string[] = [];
      for (const seconds of times) {
        await handle.prepare(seconds);
        handle.renderAt(seconds);
        drawn.push(handle.canvas.toDataURL());
      }
      return drawn;
    },
    { path: '/src/web/store.ts', times },
  );

/** Colours at points well away from the middle, where a card has no words. */
const edgeColours = (page: Page, image: string) =>
  page.evaluate(async (image) => {
    const picture = new Image();
    picture.src = image;
    await picture.decode();
    const context = new OffscreenCanvas(picture.width, picture.height).getContext('2d')!;
    context.drawImage(picture, 0, 0);
    const colours: number[] = [];
    for (let x = 20; x < picture.width; x += 150) {
      for (const y of [20, 140, 940, 1060]) {
        colours.push(...context.getImageData(x, y, 1, 1).data.slice(0, 3));
      }
    }
    return colours;
  }, image);

const canvasImage = (page: Page) =>
  page.locator('.stage canvas').evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());

test('an opening card in the preview and in the video', async ({ page }) => {
  await capture(page);
  const shot = await canvasImage(page);

  await opening(page).getByRole('checkbox', { name: 'Opening card' }).check();
  await expect(opening(page).getByLabel('Title')).toHaveValue('Fixture site');
  await expect(page.getByText('Total 6s')).toBeVisible();
  const card = await canvasImage(page);
  expect(card).not.toBe(shot);
  await opening(page).getByLabel('Second line').fill('Ada Quill');
  expect(await canvasImage(page)).not.toBe(card);

  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.locator('.shot.is-active')).toContainText('Top-left');
  await page.getByRole('button', { name: 'Pause' }).click();

  const frames = framesOf(await exportMp4(page));
  expect(frames).toHaveLength(6 * FPS);
  const [first, settled] = [frames[0]!, frames[FPS]!];
  expect(darkPixels(first, 0, WIDTH, 0, HEIGHT)).toBe(0);
  expectWords(settled);
  expectSmooth(frames, 59, 76);
});

test('a half-faded card is an even mix of card and shot, with no shift in colour', async ({
  page,
}) => {
  await capture(page);
  const [shot] = await draw(page, [0.25]);
  await opening(page).getByRole('checkbox', { name: 'Opening card' }).check();
  const [card, half] = await draw(page, [1, 2.25]);
  const [under, over, mixed] = [
    await edgeColours(page, shot!),
    await edgeColours(page, card!),
    await edgeColours(page, half!),
  ];
  // Where the shot shows bare background, card, shot and mix are all that same colour.
  expect(under.some((value, i) => Math.abs(value - over[i]!) <= 1)).toBe(true);
  for (const [i, value] of mixed.entries()) {
    expect(Math.abs(value - (under[i]! + over[i]!) / 2)).toBeLessThanOrEqual(1.5);
  }
});

test('a card without a title changes nothing', async ({ page }) => {
  await capture(page);
  const times = [0, 0.4, 2, 3.9];
  const without = await draw(page, times);

  await opening(page).getByRole('checkbox', { name: 'Opening card' }).check();
  expect(await draw(page, times)).not.toEqual(without);
  await opening(page).getByLabel('Title').fill('');
  await expect(page.getByText('left out of the video')).toBeVisible();
  await expect(page.getByText('Total 4s')).toBeVisible();
  expect(await draw(page, times)).toEqual(without);
});

test('both cards make the video five seconds longer, the same in every export', async ({ page }) => {
  await capture(page);
  await opening(page).getByRole('checkbox', { name: 'Opening card' }).check();
  await closing(page).getByRole('checkbox', { name: 'Closing card' }).check();
  await expect(closing(page).getByLabel('Title')).toHaveValue('Fixture site');
  await expect(closing(page).getByLabel('Link')).toHaveValue(new URL(site.url).host);
  await expect(page.getByText('Total 9s')).toBeVisible();

  const video = await exportMp4(page);
  const frames = framesOf(video);
  expect(frames).toHaveLength(9 * FPS);
  const last = frames.at(-1)!;
  expectWords(last);
  // Name and link, and they hold still for the last second and a half.
  expect(darkPixels(last, 0, WIDTH, 0, HEIGHT / 2)).toBeGreaterThan(200);
  expect(darkPixels(last, 0, WIDTH, HEIGHT / 2, HEIGHT)).toBeGreaterThan(100);
  expect(difference(frames.at(-45)!, last)).toBeLessThan(0.5);
  // The closing comes in from the last shot, which ends 6s into the video.
  expectSmooth(frames, 6 * FPS - 16, 6 * FPS + 12);

  await expect(page.getByRole('link', { name: /Download/ })).toBeVisible();
  await opening(page).getByLabel('Second line').fill('x');
  await expect(page.getByRole('link', { name: /Download/ })).toBeHidden();
  await opening(page).getByLabel('Second line').fill('');
  const again = framesOf(await exportMp4(page));
  expect(again).toHaveLength(frames.length);
  expect(again.every((frame, i) => frame.equals(frames[i]!))).toBe(true);
});

const hardTexts = {
  // Wide letters with nowhere to break, at the most a title can hold.
  wide: { title: 'W'.repeat(60), line: 'M'.repeat(80) },
  words: { title: 'MMMM WWWW '.repeat(6).trim(), line: 'Every boat that came and went '.repeat(3).trim().slice(0, 80) },
  emoji: { title: '🚀✨ Harbour Notes 👨‍👩‍👧‍👦🌊', line: '⚓'.repeat(40) },
  urdu: { title: 'بندرگاہ کی ڈائری: ہر کشتی کی کہانی', line: 'روزانہ لکھی جانے والی یادیں، موسم اور سفر' },
  link: { title: 'Harbour Notes', line: `harbour.example/journal/2027/${'the-longest-night-'.repeat(3)}`.slice(0, 80) },
};

/**
 * Draws the closing card's last frame with these words, and compares it with the same card with next
 * to no words: where the words are, and how much they stand out.
 */
function measureCard(page: Page, text: { title: string; line: string }, background: string) {
  return page.evaluate(
    async ({ path, text, background }) => {
      // The dev server hands out the same module instance the app uses.
      const { useShowcase } = await import(/* @vite-ignore */ path);
      async function pixels(change: { title: string; line: string }): Promise<ImageData> {
        useShowcase.getState().setCard('closing', { isOn: true, ...change });
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        const { handle, previewSeconds } = useShowcase.getState();
        handle.renderAt(previewSeconds);
        const context = new OffscreenCanvas(1920, 1080).getContext('2d')!;
        context.drawImage(handle.canvas, 0, 0);
        return context.getImageData(0, 0, 1920, 1080);
      }
      useShowcase.getState().setBackground(background);
      const bare = await pixels({ title: '.', line: '' });
      const card = await pixels(text);

      const luminance = (data: Uint8ClampedArray, i: number) => {
        const [r, g, b] = [0, 1, 2].map((c) => {
          const value = data[i + c]! / 255;
          return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
      };
      const isDark = background === 'dark';
      // The backdrop where it is closest to the ink, anywhere words are allowed.
      let backdrop = isDark ? 0 : 1;
      for (let y = 108; y < 972; y += 2) {
        for (let x = 192; x < 1728; x += 2) {
          // The dot of the bare card is in the middle.
          if (Math.abs(x - 960) < 100 && Math.abs(y - 540) < 100) continue;
          const value = luminance(bare.data, (y * 1920 + x) * 4);
          backdrop = isDark ? Math.max(backdrop, value) : Math.min(backdrop, value);
        }
      }
      const box = { left: 1920, top: 1080, right: 0, bottom: 0 };
      const rows: number[] = [];
      for (let y = 0; y < 1080; y += 1) {
        for (let x = 0; x < 1920; x += 1) {
          const i = (y * 1920 + x) * 4;
          if ([0, 1, 2].every((c) => Math.abs(card.data[i + c]! - bare.data[i + c]!) <= 12)) continue;
          box.left = Math.min(box.left, x);
          box.right = Math.max(box.right, x);
          box.top = Math.min(box.top, y);
          box.bottom = Math.max(box.bottom, y);
          rows[y] = i;
        }
      }
      return { box, backdrop, image: useShowcase.getState().handle.canvas.toDataURL('image/png') };
    },
    { path: '/src/web/store.ts', text, background },
  );
}

for (const background of ['white', 'dark']) {
  test(`hard texts stay inside the middle 80% on ${background}`, async ({ page }, info) => {
    await capture(page);
    for (const [name, text] of Object.entries(hardTexts)) {
      const { box, image } = await measureCard(page, text, background);
      await info.attach(name, { body: Buffer.from(image.split(',')[1]!, 'base64'), contentType: 'image/png' });
      expect(box.left, name).toBeGreaterThanOrEqual(192);
      expect(box.right, name).toBeLessThan(1728);
      expect(box.top, name).toBeGreaterThanOrEqual(108);
      expect(box.bottom, name).toBeLessThan(972);
      // Something was written.
      expect(box.right - box.left, name).toBeGreaterThan(300);
    }
  });

  test(`card text has a contrast of 7:1 on ${background}`, async ({ page }) => {
    await capture(page);
    await measureCard(page, { title: 'HHHH', line: 'HHHH' }, background);
    const contrasts = await page.evaluate(
      async ({ path, isDark }) => {
        const { useShowcase } = await import(/* @vite-ignore */ path);
        const { handle } = useShowcase.getState();
        const context = new OffscreenCanvas(1920, 1080).getContext('2d')!;
        context.drawImage(handle.canvas, 0, 0);
        const { data } = context.getImageData(0, 0, 1920, 1080);
        const luminance = (i: number) => {
          const [r, g, b] = [0, 1, 2].map((c) => {
            const value = data[i + c]! / 255;
            return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
          });
          return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
        };
        // The lightest backdrop on Dark, the darkest on White, over everywhere words are allowed.
        // The words are only in the middle, so the columns beside them are bare.
        let backdrop = isDark ? 0 : 1;
        for (let y = 108; y < 972; y += 2) {
          for (let x = 192; x < 700; x += 2) {
            const value = luminance((y * 1920 + x) * 4);
            backdrop = isDark ? Math.max(backdrop, value) : Math.min(backdrop, value);
          }
        }
        // The title is above the middle and the second line below it.
        return [
          [300, 520],
          [565, 800],
        ].map(([top, bottom]) => {
          let ink = isDark ? 0 : 1;
          for (let y = top!; y < bottom!; y += 1) {
            for (let x = 760; x < 1160; x += 1) {
              const value = luminance((y * 1920 + x) * 4);
              ink = isDark ? Math.max(ink, value) : Math.min(ink, value);
            }
          }
          return (Math.max(ink, backdrop) + 0.05) / (Math.min(ink, backdrop) + 0.05);
        });
      },
      { path: '/src/web/store.ts', isDark: background === 'dark' },
    );
    console.log(`Contrast on ${background}: title ${contrasts[0]!.toFixed(2)}, line ${contrasts[1]!.toFixed(2)}`);
    for (const value of contrasts) expect(value).toBeGreaterThanOrEqual(7);
  });
}
