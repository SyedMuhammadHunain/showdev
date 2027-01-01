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

function cameraAt(sequence: Shot[], pages: ScenePage[], seconds: number) {
  const view = viewAt(sequence, pages, seconds)!;
  const camera = new PerspectiveCamera(35, 16 / 9);
  camera.position.set(...view.position);
  camera.lookAt(...view.target);
  camera.rotateZ(view.rollRadians);
  camera.updateMatrixWorld();
  return { view, camera, position: new Vector3(...view.position) };
}

/** Fraction of a grid of screen points that land on the page. */
function pageShareOfFrame({ camera }: ReturnType<typeof cameraAt>, height: number): number {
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
      if (Math.abs(point.x) <= 0.5 && Math.abs(point.y) <= height / 2) hits += 1;
    }
  }
  return hits / steps ** 2;
}
