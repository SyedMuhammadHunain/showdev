import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { cameraTemplates } from '../templates/index.ts';
import type { Shot } from '../types.ts';
import {
  dissolveSeconds,
  frameCount,
  momentAt,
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
  const two = [shot('top-left', 'p0'), shot('orbit', 'p1')];
  /** The 24 frames in which the first of two 4-second shots dissolves into the second. */
  const dissolveFrames = Array.from({ length: 24 }, (_, i) => (96 + i) / 30);

  it('overlap their shots by 0.8 seconds for each change of page', () => {
    expect(totalSeconds(two, pages)).toBeCloseTo(7.2);
    expect(frameCount(two, pages, 30)).toBe(216);
    const thereAndBack = [...two, shot('straight-on', 'p0')];
    expect(totalSeconds(thereAndBack, pages)).toBeCloseTo(10.4);
    expect(frameCount(thereAndBack, pages, 30)).toBe(312);
  });

  it('show both pages during the dissolve, and one otherwise', () => {
    for (let frame = 0; frame < 216; frame += 1) {
      const { take, incoming } = momentAt(two, pages, frame / 30)!;
      const isDissolving = frame >= 96 && frame < 120;
      expect(incoming !== null, `frame ${frame}`).toBe(isDissolving);
      expect(take.pageId, `frame ${frame}`).toBe(frame < 120 ? 'p0' : 'p1');
      if (incoming) expect(incoming.pageId).toBe('p1');
    }
  });

  it('fade the second page in without a step', () => {
    const mixes = [0, ...dissolveFrames.map((s) => momentAt(two, pages, s)!.incoming!.mix), 1];
    for (let i = 1; i < mixes.length; i += 1) {
      expect(mixes[i]! - mixes[i - 1]!, `frame ${i}`).toBeGreaterThan(0);
      expect(mixes[i]! - mixes[i - 1]!, `frame ${i}`).toBeLessThan(0.07);
    }
  });

  it('keep both cameras on their own shots, moving, each as on its page alone', () => {
    for (const seconds of dissolveFrames) {
      const { take, incoming } = momentAt(two, pages, seconds)!;
      expect(take.view).toEqual(viewAt([two[0]!], [pages[0]!], seconds));
      expect(incoming!.view).toEqual(viewAt([two[1]!], [pages[1]!], seconds - 3.2));
      const next = momentAt(two, pages, seconds + 1 / 30)!;
      expect(next.take.view.position).not.toEqual(take.view.position);
    }
  });

  it('film a page the same wherever it comes in the video', () => {
    for (const { id } of pages) {
      const among = viewAt([shot('top-left', id)], pages, 2);
      expect(among).toEqual(viewAt([shot('top-left', id)], [pageOf(0, id), ...pages].slice(1), 2));
    }
  });

  it('count a dissolve as part of the shot coming in, which starts on its own after it', () => {
    expect([3.1, 3.2, 3.9, 4, 7].map((s) => shotIndexAt(two, pages, s))).toEqual([0, 1, 1, 1, 1]);
    expect(shotStartSeconds(two, pages, 0)).toBe(0);
    expect(shotStartSeconds(two, pages, 1)).toBeCloseTo(4);
  });

  it('start a flight from a page it dissolved to, as from any other', () => {
    const then = [...two, shot('bottom-right', 'p1')];
    const alone = [shot('orbit', 'p1'), shot('bottom-right', 'p1')];
    // 3.2s in, the second shot and what follows run as they would by themselves.
    for (const seconds of [4, 4.9, 6, 9]) {
      const expected = viewAt(alone, pages, seconds - 3.2)!.position;
      viewAt(then, pages, seconds)!.position.forEach((value, i) => expect(value).toBeCloseTo(expected[i]!));
    }
    expect(totalSeconds(then, pages)).toBeCloseTo(3.2 + totalSeconds(alone, pages));
  });

  it('dissolve for no more than half of a short shot, in whole frames', () => {
    expect(dissolveSeconds(4, 4)).toBe(0.8);
    expect(dissolveSeconds(1, 4)).toBe(0.5);
    expect(dissolveSeconds(4, 1.25)).toBeCloseTo(18 / 30);
    // A shot between two others is never dissolving at both ends at once.
    expect(2 * dissolveSeconds(1, 1)).toBeLessThanOrEqual(1);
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
