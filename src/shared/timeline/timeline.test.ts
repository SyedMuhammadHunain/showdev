import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { cameraTemplates } from '../templates/index.ts';
import type { Shot, Zoom } from '../types.ts';
import { frameCount, shotIndexAt, shotStartSeconds, totalSeconds, viewAt } from './index.ts';

const pageOf = (heightInWidths: number) => ({ widthPx: 1000, heightPx: heightInWidths * 1000 });
const page = pageOf(4);
const shot = (templateId: string, zoom: Zoom = 'in'): Shot => ({ id: templateId, templateId, zoom });
const shots = [shot('top-left'), shot('top-right'), shot('orbit')];
const zooms: Zoom[] = ['in', 'out', 'none'];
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
    expect(totalSeconds(farApart, pageOf(20.8))).toBe(10.5);
    const middling = totalSeconds(farApart, pageOf(5));
    expect(middling).toBeGreaterThan(9);
    expect(middling).toBeLessThan(10.5);
  });

  it('counts a transition as part of the shot it flies to', () => {
    expect([0, 3.9, 4.5, 5, 99].map((s) => shotIndexAt(shots.slice(0, 2), page, s))).toEqual([
      0, 0, 1, 1, 1,
    ]);
  });
});

describe('zoom', () => {
  it.each([
    ['in', 0.75, 0.5],
    ['out', 0.5, 0.9],
    ['none', 0.6, 0.6],
  ] as const)('%s goes from %s to %s page widths away', (zoom, start, end) => {
    for (const template of cameraTemplates) {
      const only = [shot(template.id, zoom)];
      expect(viewAt(only, page, 0)!.distance).toBeCloseTo(start);
      expect(viewAt(only, page, 4)!.distance).toBeCloseTo(end);
    }
  });
});

const everyPair = cameraTemplates.flatMap((a) =>
  cameraTemplates.flatMap((b) => heights.map((height) => [a.id, b.id, height] as const)),
);

describe.each(zooms)('camera with zoom %s', (zoom) => {
  it.each(everyPair)('%s to %s on a page %s widths tall is smooth and stays on the page', (a, b, height) => {
    const tall = pageOf(height);
    const pair = [shot(a, zoom), shot(b, zoom)];
    const cameras = Array.from({ length: frameCount(pair, tall, 30) }, (_, i) =>
      cameraAt(pair, tall, i / 30),
    );
    expect(cameras.length).toBeGreaterThanOrEqual(270);
    for (let i = 2; i < cameras.length; i += 1) {
      const [p, q, r] = [cameras[i - 2]!, cameras[i - 1]!, cameras[i]!];
      const jolt = r.position.clone().sub(q.position).sub(q.position.clone().sub(p.position));
      expect(jolt.length(), `position at frame ${i}`).toBeLessThan(0.025);
      for (const axis of ['yaw', 'pitch', 'roll'] as const) {
        const turn = r.view[axis] - q.view[axis] - (q.view[axis] - p.view[axis]);
        expect(Math.abs(turn), `${axis} at frame ${i}`).toBeLessThan(0.5);
      }
    }
    for (let i = 0; i < cameras.length; i += 6) {
      expect(cameras[i]!.view.distance).toBeLessThanOrEqual(0.95);
      expect(pageShareOfFrame(cameras[i]!, height), `frame ${i}`).toBeGreaterThan(0.4);
    }
  });
});

function cameraAt(sequence: Shot[], tall: typeof page, seconds: number) {
  const view = viewAt(sequence, tall, seconds)!;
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
