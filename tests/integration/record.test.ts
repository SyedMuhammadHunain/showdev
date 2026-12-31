import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { captureRoutes } from '../../src/server/capture/routes.ts';
import { LOOP_FRAMES } from '../../src/shared/config.ts';
import type { CapturedPage, MovingRegion } from '../../src/shared/types.ts';
import { startFixtureSite } from '../fixture-server.ts';

let site: Awaited<ReturnType<typeof startFixtureSite>>;
let page: CapturedPage;
beforeAll(async () => {
  site = await startFixtureSite();
  const response = await captureRoutes.request('/capture', {
    method: 'POST',
    body: JSON.stringify({ url: `${site.url}moving.html` }),
  });
  page = (await response.json()) as CapturedPage;
}, 170_000);
afterAll(() => site.stop());

/** Horizontal centre, in CSS px on the page, of the pixels where one colour channel dominates. */
function centreOf(
  region: MovingRegion,
  frame: number,
  isMatch: (rgb: number[]) => boolean,
  id = page.id,
) {
  const file = path.resolve('.demo-cr/captures', id, region.name, `${frame}.jpg`);
  const width = Math.round(region.widthPx / 2);
  const height = Math.round(region.heightPx / 2);
  const { stdout } = spawnSync('ffmpeg', [
    '-loglevel', 'error', '-i', file, '-vf', `scale=${width}:${height},format=rgb24`,
    '-f', 'rawvideo', '-',
  ], { maxBuffer: 32 * 1024 * 1024 });
  let sum = 0;
  let count = 0;
  for (let i = 0; i < width * height; i += 1) {
    if (!isMatch([stdout[i * 3]!, stdout[i * 3 + 1]!, stdout[i * 3 + 2]!])) continue;
    sum += i % width;
    count += 1;
  }
  return count ? sum / count + region.leftPx / 2 : null;
}

const movers = [
  ['canvas', 150, 2 * 2, ([r, g, b]: number[]) => r! > 180 && g! < 90 && b! > 180],
  ['CSS animation', 1450, 400 * 0.016, ([r, g, b]: number[]) => g! > 180 && r! < 90 && b! < 90],
  ['GIF', 2800, null, ([r, g, b]: number[]) => r! > 180 && g! < 90 && b! < 90],
  ['video', 4100, null, ([r, g, b]: number[]) => b! > 180 && r! < 90 && g! < 90],
] as const;

describe('recording what moves by itself', () => {
  it('finds the four moving areas and leaves the rest still', () => {
    expect(page.regions).toHaveLength(4);
    expect(page.skippedRegionCount).toBe(0);
    const area = page.regions.reduce((sum, r) => sum + r.widthPx * r.heightPx, 0);
    expect(area).toBeLessThan(page.widthPx * page.heightPx * 0.25);
  });

  it.each(movers)('%s keeps moving', (_, yCss, perFrame, isMatch) => {
    const region = page.regions.find(
      (r) => r.topPx <= yCss * 2 && r.topPx + r.heightPx >= yCss * 2,
    )!;
    const centres = [40, 41, 42, 43, 44, 45, 46].map((frame) => centreOf(region, frame, isMatch));
    if (perFrame === null) {
      expect(new Set(centres).size).toBeGreaterThan(1);
      return;
    }
    // Even steps, forgiving the one jump where the animation itself starts over.
    const steps = centres.slice(1).map((centre, i) => centre! - centres[i]!);
    const even = steps.filter((step) => Math.abs(step - perFrame) < 2.5);
    expect(even.length, `steps: ${steps.join(' ')}`).toBeGreaterThanOrEqual(steps.length - 1);
  });

  it('serves exactly one loop of frames', async () => {
    const at = (frame: number | string) =>
      captureRoutes.request(`/captures/${page.id}/${page.regions[0]!.name}/${frame}.jpg`);
    expect(LOOP_FRAMES).toBe(180);
    expect((await at(0)).headers.get('content-type')).toBe('image/jpeg');
    expect((await at(LOOP_FRAMES - 1)).status).toBe(200);
    expect((await at(LOOP_FRAMES)).status).toBe(404);
    expect((await at('..%2F..%2F0')).status).toBe(404);
  });
});

it('records a canvas that fills the screen and is wiped by every resize', async () => {
  const response = await captureRoutes.request('/capture', {
    method: 'POST',
    body: JSON.stringify({ url: `${site.url}hero.html` }),
  });
  const hero = (await response.json()) as CapturedPage;
  expect(hero.regions).toHaveLength(1);
  const isMagenta = ([r, g, b]: number[]) => r! > 180 && g! < 90 && b! > 180;
  const centres = [20, 60, 100, 140, 179].map((frame) =>
    centreOf(hero.regions[0]!, frame, isMagenta, hero.id),
  );
  expect(centres).not.toContain(null);
  // The still page underneath shows it too, for when a recording fails.
  const firstTile = path.resolve('.demo-cr/captures', hero.id, 'tile-0.png');
  const { stdout } = spawnSync('ffmpeg', [
    '-loglevel', 'error', '-i', firstTile, '-vf', 'crop=2880:1000:0:0,scale=288:100,format=rgb24',
    '-f', 'rawvideo', '-',
  ]);
  const pixels = Array.from({ length: 28_800 }, (_, i) => [...stdout.subarray(i * 3, i * 3 + 3)]);
  expect(pixels.some(isMagenta)).toBe(true);
  expect(new Set(centres).size).toBe(centres.length);
}, 100_000);
