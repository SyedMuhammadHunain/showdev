import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { cameraTemplates } from '../templates/index.ts';
import type { Shot } from '../types.ts';
import {
  frameCount,
  placePages,
  shotIndexAt,
  shotStartSeconds,
  totalSeconds,
  viewAt,
  type ScenePage,
} from './index.ts';

const pageOf = (heightInWidths: number, id = 'p0'): ScenePage => ({
  id,
  widthPx: 1000,
  heightPx: heightInWidths * 1000,
});
const page = [pageOf(4)];
const shot = (templateId: string, pageId = 'p0'): Shot => ({ id: templateId, templateId, pageId });
const shots = [shot('top-left'), shot('top-right'), shot('orbit')];
/** Page heights in page widths: from a single screen to the 30,000px capture limit. */
const heights = [0.625, 1.5, 4, 20.8];

describe('sequence timing', () => {
  it('is empty without shots', () => {
    expect(totalSeconds([], page)).toBe(0);
    expect(viewAt([], page, 1)).toBeNull();
    expect(shotIndexAt([], page, 1)).toBe(-1);
  });

  it('adds a 1-second transition between nearby shots', () => {
    expect(totalSeconds(shots.slice(0, 1), page)).toBe(4);
    expect(totalSeconds(shots.slice(0, 2), page)).toBe(9);
    expect(shotStartSeconds(shots, page, 1)).toBe(5);
    expect(frameCount(shots.slice(0, 2), page, 30)).toBe(270);
  });

  it('takes longer, up to 2.5 seconds, to cross a tall page', () => {
    const farApart = [shot('top-left'), shot('bottom-right')];
    expect(totalSeconds(farApart, [pageOf(20.8)])).toBe(10.5);
    const middling = totalSeconds(farApart, [pageOf(5)]);
    expect(middling).toBeGreaterThan(9);
    expect(middling).toBeLessThan(10.5);
  });

  it('counts a transition as part of the shot it flies to', () => {
    expect([0, 3.9, 4.5, 5, 99].map((s) => shotIndexAt(shots.slice(0, 2), page, s))).toEqual([
      0, 0, 1, 1, 1,
    ]);
  });
});

describe('camera distance', () => {
  it.each(cameraTemplates)('$name moves gently closer, from 0.75 to 0.5 page widths', ({ id }) => {
    expect(viewAt([shot(id)], page, 0)!.distance).toBeCloseTo(0.75);
    expect(viewAt([shot(id)], page, 4)!.distance).toBeCloseTo(0.5);
  });
});

describe('several pages', () => {
  const pages = [pageOf(4, 'p0'), pageOf(1.5, 'p1'), pageOf(8, 'p2')];

  it('stand side by side, apart, with their tops level', () => {
    const places = placePages(pages);
    expect(places[0]).toEqual({ x: 0, y: 0 });
    for (let i = 1; i < pages.length; i += 1) {
      // Wide enough that the shadows of neighbours do not overlap.
      expect(places[i]!.x - places[i - 1]!.x).toBeGreaterThanOrEqual(1.32);
      const top = places[i]!.y + pages[i]!.heightPx / pages[i]!.widthPx / 2;
      expect(top).toBeCloseTo(2);
    }
  });

  it('are each filmed where they stand, as they would be alone', () => {
    const places = placePages(pages);
    for (const [i, { id }] of pages.entries()) {
      for (const seconds of [0, 2, 4]) {
        const alone = viewAt([shot('top-left', id)], [pages[i]!], seconds)!;
        const among = viewAt([shot('top-left', id)], pages, seconds)!;
        expect(among.x).toBeCloseTo(alone.x + places[i]!.x);
        expect(among.y).toBeCloseTo(alone.y + places[i]!.y);
      }
    }
  });

  it('are flown between without a cut, in 1 to 2.5 seconds', () => {
    const across = [shot('top-left', 'p0'), shot('top-left', 'p2')];
    const flight = shotStartSeconds(across, pages, 1) - 4;
    expect(flight).toBeGreaterThanOrEqual(1);
    expect(flight).toBeLessThanOrEqual(2.5);
    expect(shotIndexAt(across, pages, 4 + flight / 2)).toBe(1);
  });

  it('refuse a shot of a page that is not there', () => {
    expect(() => totalSeconds([shot('orbit', 'gone')], pages)).toThrow('Unknown page');
  });
});

const everyPair = cameraTemplates.flatMap((a) =>
  cameraTemplates.flatMap((b) => heights.map((height) => [a.id, b.id, height] as const)),
);

/** No jump in place or angle from one frame to the next, transitions included. */
function expectSmooth(cameras: ReturnType<typeof cameraAt>[]) {
  for (let i = 2; i < cameras.length; i += 1) {
    const [p, q, r] = [cameras[i - 2]!, cameras[i - 1]!, cameras[i]!];
    const jolt = r.position.clone().sub(q.position).sub(q.position.clone().sub(p.position));
    expect(jolt.length(), `position at frame ${i}`).toBeLessThan(0.025);
    for (const axis of ['yaw', 'pitch', 'roll'] as const) {
      const turn = r.view[axis] - q.view[axis] - (q.view[axis] - p.view[axis]);
      expect(Math.abs(turn), `${axis} at frame ${i}`).toBeLessThan(0.5);
    }
  }
}

const framesOf = (sequence: Shot[], pages: ScenePage[]) =>
  Array.from({ length: frameCount(sequence, pages, 30) }, (_, i) =>
    cameraAt(sequence, pages, i / 30),
  );

describe('camera movement', () => {
  it.each(everyPair)('%s to %s on a page %s widths tall is smooth and stays on the page', (a, b, height) => {
    const cameras = framesOf([shot(a), shot(b)], [pageOf(height)]);
    expect(cameras.length).toBeGreaterThanOrEqual(270);
    expectSmooth(cameras);
    for (let i = 0; i < cameras.length; i += 6) {
      expect(cameras[i]!.view.distance).toBeLessThanOrEqual(0.76);
      expect(pageShareOfFrame(cameras[i]!, height), `frame ${i}`).toBeGreaterThan(0.4);
    }
  });

  // Six pages is the limit, so the ends of a row of six are the longest flight there is.
  const row = (first: number, last: number) =>
    [first, 1.5, 4, 0.625, 8, last].map((height, i) => pageOf(height, `p${i}`));

  it.each(everyPair)('%s to %s is as smooth across six pages (%s widths tall)', (a, b, height) => {
    for (const pages of [row(height, height), row(height, 0.625), row(0.625, height)]) {
      expectSmooth(framesOf([shot(a, 'p0'), shot(b, 'p5')], pages));
      expectSmooth(framesOf([shot(a, 'p5'), shot(b, 'p0')], pages));
      expectSmooth(framesOf([shot(a, 'p0'), shot(b, 'p1'), shot(a, 'p0')], pages));
    }
  });
});

describe('flights between a tall page and a short one', () => {
  /** Pages by their height at the 1440px capture width, as pairs that once flew through nothing. */
  const pairs = [
    [15_000, 1_500],
    [29_650, 1_800],
    [30_000, 900],
    [9_123, 5_000],
  ] as const;

  it.each(pairs)('%i and %i px: a page stays in sight, smoothly, both ways', (tall, short) => {
    const pages = [pageOf(tall / 1440, 'p0'), pageOf(short / 1440, 'p1')];
    let longestEmpty = 0;
    for (const first of cameraTemplates) {
      for (const second of cameraTemplates) {
        for (const [from, to] of [['p0', 'p1'], ['p1', 'p0']] as const) {
          const shots = [shot(first.id, from), shot(second.id, to)];
          const arrival = shotStartSeconds(shots, pages, 1);
          const frames = (arrival - first.durationSeconds) * 30;
          expect(frames).toBeCloseTo(Math.round(frames));
          expect(frames).toBeGreaterThanOrEqual(30 - 0.001);
          expect(frames).toBeLessThanOrEqual(75 + 0.001);

          const cameras = framesOf(shots, pages);
          expectSmooth(cameras);
          const inFlight = cameras.slice(first.durationSeconds * 30, Math.round(arrival * 30));
          const empty = inFlight.filter((camera) => shareOfPages(camera, pages) < 0.1).length;
          longestEmpty = Math.max(longestEmpty, empty / 30);
        }
      }
    }
    expect(longestEmpty, 'seconds of almost only background').toBeLessThanOrEqual(0.25);
  });
});

function cameraAt(sequence: Shot[], pages: ScenePage[], seconds: number) {
  const view = viewAt(sequence, pages, seconds)!;
  const camera = new PerspectiveCamera(35, 16 / 9);
  camera.position.set(...view.position);
  camera.lookAt(...view.target);
  camera.rotateZ(view.rollRadians);
  camera.updateMatrixWorld();
  return { view, camera, position: new Vector3(...view.position) };
}

/** Fraction of a grid of screen points that land on a page. */
function shareOfPages({ camera }: ReturnType<typeof cameraAt>, pages: ScenePage[]): number {
  const places = placePages(pages);
  let hits = 0;
  const steps = 16;
  for (let i = 0; i < steps; i += 1) {
    for (let j = 0; j < steps; j += 1) {
      const ray = new Vector3(((i + 0.5) / steps) * 2 - 1, ((j + 0.5) / steps) * 2 - 1, 0.5)
        .unproject(camera)
        .sub(camera.position);
      const distance = -camera.position.z / ray.z;
      if (distance <= 0) continue;
      const point = ray.multiplyScalar(distance).add(camera.position);
      const isOnPage = pages.some(
        (page, k) =>
          Math.abs(point.x - places[k]!.x) <= 0.5 &&
          Math.abs(point.y - places[k]!.y) <= page.heightPx / page.widthPx / 2,
      );
      if (isOnPage) hits += 1;
    }
  }
  return hits / steps ** 2;
}

const pageShareOfFrame = (camera: ReturnType<typeof cameraAt>, height: number) =>
  shareOfPages(camera, [pageOf(height)]);
