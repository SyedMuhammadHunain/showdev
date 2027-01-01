import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { cameraTemplates } from '../../shared/templates/index.ts';
import { frameCount, shotStartSeconds, viewAt } from '../../shared/timeline/index.ts';
import type { CapturedPage, Shot } from '../../shared/types.ts';
import { REACH } from './tile-store.ts';
import { aimHeights } from './view.ts';

const pageOf = (id: string, heightInWidths: number) =>
  ({ id, widthPx: 1000, heightPx: heightInWidths * 1000 }) as CapturedPage;
const pages = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => pageOf(id, 10));
const shot = (pageId: string): Shot => ({ id: pageId, templateId: 'top-left', pageId });

describe('aimHeights', () => {
  it('gives full-size pictures only to the pages the camera can see', () => {
    const shots = [shot('a'), shot('f')];
    const seen = (seconds: number) =>
      aimHeights(pages, shots, seconds).flatMap((height, i) => (height === null ? [] : [i]));

    expect(seen(0)[0]).toBe(0);
    expect(seen(0).length).toBeLessThanOrEqual(2);
    expect(seen(shotStartSeconds(shots, pages, 1) + 1)).toContain(5);

    const onTheWay = new Set<number>();
    for (let frame = 0; frame < 330; frame += 1) {
      const now = seen(frame / 30);
      // Never the whole row at once, which is what keeps the memory bounded.
      expect(now.length, `frame ${frame}`).toBeLessThanOrEqual(3);
      now.forEach((i) => onTheWay.add(i));
    }
    expect([...onTheWay].sort()).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('measures each height from the middle of its own page', () => {
    const uneven = [pageOf('a', 10), pageOf('b', 2)];
    // The top of either page is half its height above its middle.
    const [height] = aimHeights(uneven, [shot('b')], 0).slice(1);
    expect(height).toBeGreaterThan(0.5);
    expect(height).toBeLessThan(1);
  });

  it('sees a lone page', () => {
    expect(aimHeights([pageOf('a', 4)], [], 0)[0]).not.toBeNull();
  });
});

it('no template sees further up or down the page than the pictures are loaded', () => {
  let furthest = 0;
  for (const height of [1.5, 4, 20.8]) {
    const two = [pageOf('a', height), pageOf('b', height)];
    for (const first of cameraTemplates) {
      for (const second of cameraTemplates) {
        const shots = [
          { id: '1', templateId: first.id, pageId: 'a' },
          { id: '2', templateId: second.id, pageId: 'b' },
        ];
        for (let frame = 0; frame < frameCount(shots, two, 30); frame += 3) {
          const view = viewAt(shots, two, frame / 30)!;
          const camera = new PerspectiveCamera(35, 16 / 9);
          camera.position.set(...view.position);
          camera.lookAt(...view.target);
          camera.rotateZ(view.rollRadians);
          camera.updateMatrixWorld();
          for (const [x, y] of [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
          ] as const) {
            const ray = new Vector3(x, y, 0.5).unproject(camera).sub(camera.position);
            const hit = camera.position.y - (ray.y * camera.position.z) / ray.z;
            furthest = Math.max(furthest, Math.abs(hit - view.target[1]));
          }
        }
      }
    }
  }
  // Drift adds a little on top.
  expect(furthest).toBeLessThan(REACH - 0.1);
});
