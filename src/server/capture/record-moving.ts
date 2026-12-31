import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Page } from 'playwright';
import { LOOP_FRAMES } from '../../shared/config.ts';
import type { MovingRegion } from '../../shared/types.ts';
import { blend, changedBoxes, type Box } from './image-lab.ts';
import { advance, advanceFrame } from './page-clock.ts';
import { scrollTo, setFixedElementsHidden } from './prepare-page.ts';
import { captureProgress } from './progress.ts';

const MAX_REGIONS = 4;
/** Extra frames recorded after the loop, faded into its start to soften the join. */
const BLEND_FRAMES = 15;
const RECORDING_BUDGET_MS = 170_000;
const PADDING_CSS_PX = 16;

interface Capture {
  page: Page;
  /** Blank page of the same browser, used to compare and mix pictures. */
  lab: Page;
  directory: string;
  viewport: { width: number; height: number };
  scale: number;
  pageHeightCssPx: number;
}

/** Finds what moves by itself on a frozen page and records a loop of each area. */
export async function recordMoving(
  capture: Capture,
): Promise<{ regions: MovingRegion[]; skippedRegionCount: number }> {
  const deadline = Date.now() + RECORDING_BUDGET_MS;
  const boxes = await findMoving(capture);
  boxes.sort((a, b) => b.width * b.height - a.width * a.height);
  const chosen = boxes.slice(0, MAX_REGIONS);
  const regions: MovingRegion[] = [];
  for (const [i, box] of chosen.entries()) {
    const name = `region-${i}`;
    try {
      await recordLoop(capture, box, name, deadline, (share) =>
        captureProgress.set(
          `Recording animation ${i + 1} of ${chosen.length}: ${Math.round(share * 100)}%`,
        ),
      );
      regions.push({
        name,
        leftPx: box.x * capture.scale,
        topPx: box.y * capture.scale,
        widthPx: box.width * capture.scale,
        heightPx: box.height * capture.scale,
      });
    } catch (error) {
      if (capture.page.isClosed()) throw error;
      console.error(`Animation ${i + 1} was not recorded:`, error);
      await rm(path.join(capture.directory, name), { recursive: true, force: true });
    }
  }
  return { regions, skippedRegionCount: boxes.length - regions.length };
}

async function findMoving(capture: Capture): Promise<Box[]> {
  const { page, lab, viewport, pageHeightCssPx } = capture;
  const found: Box[] = [];
  for (let y = 0; y < pageHeightCssPx; y += viewport.height) {
    captureProgress.set(`Looking for animations: ${Math.round((y / pageHeightCssPx) * 100)}%`);
    await goTo(page, y);
    const pictures = [await look(page)];
    for (const waitMs of [400, 800]) {
      await advance(page, waitMs);
      pictures.push(await look(page));
    }
    if ((await changedBoxes(lab, pictures)).length === 0) continue;
    // Something moves here. Watch longer, to learn how far it goes.
    for (let i = 0; i < 4; i += 1) {
      await advance(page, 1_100);
      pictures.push(await look(page));
    }
    const boxes = await changedBoxes(lab, pictures);
    found.push(...(await growToElements(page, boxes)));
  }
  const bounds = { x: 0, y: 0, width: viewport.width, height: pageHeightCssPx };
  return mergeTouching(
    found.map((box) => fitHeight(pad(box, bounds), viewport.height)),
    viewport.height,
  );
}

const look = (page: Page) => page.screenshot({ scale: 'css' });

/** Scrolls and lets the page react, because many animations only run while on screen. */
async function goTo(page: Page, y: number): Promise<void> {
  await scrollTo(page, y);
  // The still image shows fixed elements on the first screen only.
  await setFixedElementsHidden(page, y > 0);
  await advance(page, 640);
}

/**
 * Moves boxes to page coordinates. Widens them to the whole canvas, video or image inside, and to
 * the full path of a CSS animation, which a few pictures show only parts of.
 */
function growToElements(page: Page, boxes: readonly Box[]): Promise<Box[]> {
  return page.evaluate((input) => {
    const elements = Array.from(document.querySelectorAll('canvas, video, img'), (element) =>
      element.getBoundingClientRect(),
    ).filter((rect) => rect.width > 0 && rect.height > 0);
    const paths: { left: number; top: number; right: number; bottom: number }[] = [];
    for (const animation of document.getAnimations()) {
      const effect = animation.effect;
      if (animation.timeline !== document.timeline || !(effect instanceof KeyframeEffect)) continue;
      const { duration, iterations } = effect.getComputedTiming();
      if (iterations !== Infinity || typeof duration !== 'number' || !effect.target) continue;
      const time = animation.currentTime;
      const path = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
      for (let step = 0; step <= 12; step += 1) {
        animation.currentTime = (duration * Math.min(step, 11.99)) / 12;
        const rect = effect.target.getBoundingClientRect();
        path.left = Math.min(path.left, rect.left);
        path.top = Math.min(path.top, rect.top);
        path.right = Math.max(path.right, rect.right);
        path.bottom = Math.max(path.bottom, rect.bottom);
      }
      animation.currentTime = time;
      paths.push(path);
    }
    return input.map((box) => {
      let [left, top, right, bottom] = [box.x, box.y, box.x + box.width, box.y + box.height];
      for (const rect of elements) {
        const overlapWidth = Math.min(right, rect.right) - Math.max(left, rect.left);
        const overlapHeight = Math.min(bottom, rect.bottom) - Math.max(top, rect.top);
        // Mostly inside, so that a small thing moving over a big still image stays small.
        const isInside =
          overlapWidth > 0.8 * box.width && overlapHeight > 0.8 * box.height;
        if (!isInside) continue;
        left = Math.min(left, rect.left);
        top = Math.min(top, rect.top);
        right = Math.max(right, rect.right);
        bottom = Math.max(bottom, rect.bottom);
      }
      for (const path of paths) {
        const isTouching =
          path.left < right && path.right > left && path.top < bottom && path.bottom > top;
        if (!isTouching) continue;
        left = Math.min(left, path.left);
        top = Math.min(top, path.top);
        right = Math.max(right, path.right);
        bottom = Math.max(bottom, path.bottom);
      }
      return {
        x: left + window.scrollX,
        y: top + window.scrollY,
        width: right - left,
        height: bottom - top,
      };
    });
  }, boxes);
}

function pad(box: Box, bounds: Box): Box {
  const x = Math.max(bounds.x, Math.floor(box.x - PADDING_CSS_PX));
  const y = Math.max(bounds.y, Math.floor(box.y - PADDING_CSS_PX));
  const right = Math.min(bounds.width, Math.ceil(box.x + box.width + PADDING_CSS_PX));
  const bottom = Math.min(bounds.height, Math.ceil(box.y + box.height + PADDING_CSS_PX));
  return { x, y, width: right - x, height: bottom - y };
}

/**
 * Trims a box to one screen. A picture taller than the screen makes Chrome resize the page, and
 * many canvases are blank from a resize until their next frame.
 */
function fitHeight(box: Box, maxHeight: number): Box {
  if (box.height <= maxHeight) return box;
  const y = box.y === 0 ? 0 : Math.round(box.y + (box.height - maxHeight) / 2);
  return { ...box, y, height: maxHeight };
}

/** Joins boxes that touch, unless the result would be taller than `maxHeight`. */
export function mergeTouching(boxes: readonly Box[], maxHeight = Infinity): Box[] {
  const merged: Box[] = [];
  for (const box of boxes) {
    if (box.width <= 0 || box.height <= 0) continue;
    let current = box;
    // A merged box can reach others that neither part touched before.
    for (let i = 0; i < merged.length; ) {
      const other = merged[i]!;
      const isApart =
        current.x > other.x + other.width ||
        other.x > current.x + current.width ||
        current.y > other.y + other.height ||
        other.y > current.y + current.height;
      const joinedHeight =
        Math.max(current.y + current.height, other.y + other.height) - Math.min(current.y, other.y);
      if (isApart || joinedHeight > maxHeight) {
        i += 1;
        continue;
      }
      merged.splice(i, 1);
      const x = Math.min(current.x, other.x);
      const y = Math.min(current.y, other.y);
      current = {
        x,
        y,
        width: Math.max(current.x + current.width, other.x + other.width) - x,
        height: Math.max(current.y + current.height, other.y + other.height) - y,
      };
      i = 0;
    }
    merged.push(current);
  }
  return merged;
}

async function recordLoop(
  { page, lab, directory, viewport }: Capture,
  box: Box,
  name: string,
  deadline: number,
  onProgress: (share: number) => void,
): Promise<void> {
  const folder = path.join(directory, name);
  await mkdir(folder);
  const isOnFirstScreen = box.y + box.height <= viewport.height;
  await goTo(page, isOnFirstScreen ? 0 : Math.max(0, box.y + (box.height - viewport.height) / 2));

  const scrollY = await page.evaluate(() => window.scrollY);
  const clip = { ...box, y: box.y - scrollY };

  const opening: Buffer[] = [];
  const total = LOOP_FRAMES + BLEND_FRAMES;
  for (let i = 0; i < total; i += 1) {
    if (Date.now() > deadline) throw new Error('Ran out of recording time.');
    await advanceFrame(page);
    const picture = await page.screenshot({ clip, type: 'jpeg', quality: 90 });
    if (i < BLEND_FRAMES) {
      opening.push(picture);
    } else if (i < LOOP_FRAMES) {
      await writeFile(path.join(folder, `${i}.jpg`), picture);
    } else {
      // These follow the loop's last frame, so fading from them into the opening hides the jump.
      const frame = i - LOOP_FRAMES;
      const share = (frame + 1) / (BLEND_FRAMES + 1);
      const mixed = await blend(lab, picture, opening[frame]!, share);
      await writeFile(path.join(folder, `${frame}.jpg`), mixed);
    }
    onProgress((i + 1) / total);
  }
}
