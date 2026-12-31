import { setTimeout as sleep } from 'node:timers/promises';
import type { Page } from 'playwright';

// As in prepare-page.ts, functions passed to page.evaluate must not name inner functions.

/** Playwright's fake clock draws one browser frame every 16 ms. */
const TICK_MS = 16;
/** Two browser frames per video frame. Exact 33.3 ms steps would sometimes contain three. */
const TICKS_PER_FRAME = 2;
/** Real time for web workers, e.g. a physics engine, to answer before the next frame. */
const WORKER_WAIT_MS = 12;
const MEDIA_TIMEOUT_MS = 2_000;
const MAX_ANIMATED_IMAGES = 12;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

interface SteppedImage {
  image: HTMLImageElement;
  frames: string[];
  /** When each frame ends, in ms from the start. */
  ends: number[];
  timeMs: number;
  shown: number;
}

declare global {
  interface Window {
    demoCrImages?: SteppedImage[];
  }
}

/**
 * Stops time on a page opened with `page.clock.install()`. From here on nothing moves unless
 * `advance` is called, so a slow computer still records smooth motion.
 */
export async function freeze(page: Page): Promise<void> {
  const nowMs = await page.evaluate(() => Date.now());
  await page.clock.pauseAt(nowMs + 1_000);
  await page.evaluate(() => {
    for (const video of document.querySelectorAll('video')) {
      if (video.paused || video.ended) continue;
      video.dataset.demoCrPlaying = '';
      video.pause();
    }
  });
  await advanceMedia(page, 0);
}

/** Moves the page forward by one video frame. */
export async function advanceFrame(page: Page): Promise<void> {
  for (let tick = 0; tick < TICKS_PER_FRAME; tick += 1) {
    await page.clock.runFor(TICK_MS);
    await sleep(WORKER_WAIT_MS);
  }
  await advanceMedia(page, TICK_MS * TICKS_PER_FRAME);
}

/** Moves the page forward in one go, without care for smoothness. */
export async function advance(page: Page, ms: number): Promise<void> {
  await page.clock.runFor(ms);
  await sleep(WORKER_WAIT_MS * 3);
  await advanceMedia(page, ms);
}

/** CSS animations, videos and animated images do not follow the fake clock. */
async function advanceMedia(page: Page, ms: number): Promise<void> {
  const moved = page.evaluate(async (stepMs) => {
    for (const animation of document.getAnimations()) {
      // Scroll-driven animations measure progress, not time.
      if (animation.timeline !== document.timeline) continue;
      if (animation.playState === 'running') animation.pause();
      if (animation.playState !== 'paused') continue;
      animation.currentTime = Number(animation.currentTime ?? 0) + stepMs;
    }
    for (const stepped of window.demoCrImages ?? []) {
      const total = stepped.ends.at(-1) ?? 1;
      stepped.timeMs = (stepped.timeMs + stepMs) % total;
      const next = stepped.ends.findIndex((end) => stepped.timeMs < end);
      if (next === stepped.shown || next < 0) continue;
      stepped.shown = next;
      stepped.image.src = stepped.frames[next]!;
      await stepped.image.decode().catch(() => {});
    }
    for (const video of document.querySelectorAll<HTMLVideoElement>(
      'video[data-demo-cr-playing]',
    )) {
      if (stepMs === 0 || !Number.isFinite(video.duration) || video.duration === 0) continue;
      await new Promise((resolve) => {
        video.addEventListener('seeked', resolve, { once: true });
        video.currentTime = (video.currentTime + stepMs / 1000) % video.duration;
      });
    }
  }, ms);
  const isDone = await Promise.race([
    moved.then(() => true),
    sleep(MEDIA_TIMEOUT_MS).then(() => false),
  ]);
  if (isDone) return;
  moved.catch(() => {});
  // A video that cannot seek would cost this wait on every frame, so it stays still from now on.
  await page.evaluate(() => {
    for (const video of document.querySelectorAll('video')) {
      if (video.seeking) delete video.dataset.demoCrPlaying;
    }
  });
}

/** Splits GIFs and animated WebPs into frames, so that they can be stepped like everything else. */
export async function splitAnimatedImages(page: Page, urls: Iterable<string>): Promise<void> {
  const shown = new Set(
    await page.evaluate(() => Array.from(document.images, (image) => image.currentSrc)),
  );
  const candidates = [...new Set(urls)].filter((url) => shown.has(url));
  for (const url of candidates.slice(0, MAX_ANIMATED_IMAGES)) {
    try {
      const response = await page.context().request.get(url, { timeout: 5_000 });
      const body = await response.body();
      if (body.length > MAX_IMAGE_BYTES) continue;
      await page.evaluate(splitImage, {
        url,
        type: response.headers()['content-type']?.split(';')[0] ?? 'image/gif',
        base64: body.toString('base64'),
      });
    } catch {
      // It keeps playing at its own pace, which is still better than nothing.
    }
  }
}

async function splitImage(source: { url: string; type: string; base64: string }): Promise<void> {
  // Only available on https and localhost pages.
  if (!('ImageDecoder' in window)) return;
  const data = Uint8Array.from(atob(source.base64), (char) => char.charCodeAt(0));
  const decoder = new ImageDecoder({ data, type: source.type });
  await decoder.tracks.ready;
  await decoder.completed;
  const count = Math.min(decoder.tracks.selectedTrack?.frameCount ?? 1, 200);
  if (count < 2) return;
  const frames: string[] = [];
  const ends: number[] = [];
  const canvas = document.createElement('canvas');
  for (let frameIndex = 0; frameIndex < count; frameIndex += 1) {
    const { image } = await decoder.decode({ frameIndex });
    canvas.width = image.displayWidth;
    canvas.height = image.displayHeight;
    canvas.getContext('2d')!.drawImage(image, 0, 0);
    frames.push(canvas.toDataURL());
    ends.push((ends.at(-1) ?? 0) + Math.max(20, (image.duration ?? 100_000) / 1000));
    image.close();
  }
  window.demoCrImages ??= [];
  for (const image of document.images) {
    if (image.currentSrc !== source.url) continue;
    const box = image.getBoundingClientRect();
    image.closest('picture')?.querySelectorAll('source').forEach((element) => element.remove());
    image.removeAttribute('srcset');
    // The size could otherwise change with the source.
    image.style.width = `${box.width}px`;
    image.style.height = `${box.height}px`;
    image.src = frames[0]!;
    window.demoCrImages.push({ image, frames, ends, timeMs: 0, shown: 0 });
  }
}
