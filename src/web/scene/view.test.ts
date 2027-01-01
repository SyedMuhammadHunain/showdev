import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { cameraTemplates } from '../../shared/templates/index.ts';
import { frameCount, viewAt } from '../../shared/timeline/index.ts';
import type { CapturedPage, Shot } from '../../shared/types.ts';
import { REACH } from './tile-store.ts';
import { aimHeights, picturesAt } from './view.ts';

const pageOf = (id: string, heightInWidths: number) =>
  ({ id, widthPx: 1000, heightPx: heightInWidths * 1000 }) as CapturedPage;
const pages = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => pageOf(id, 10));
const shot = (pageId: string): Shot => ({ id: pageId, templateId: 'top-left', pageId });

describe('aimHeights', () => {
  it('gives full-size pictures to the one page on screen, or two in a dissolve', () => {
    const shots = [shot('a'), shot('f')];
    const seen = (seconds: number) =>
      aimHeights(pages, shots, seconds).flatMap((height, i) => (height === null ? [] : [i]));

    expect(seen(0)).toEqual([0]);
    expect(seen(3.6)).toEqual([0, 5]);
    expect(seen(5)).toEqual([5]);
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

describe('picturesAt', () => {
  it('is one picture, or during a dissolve the outgoing one and the incoming one', () => {
    const shots = [shot('a'), shot('b')];
    expect(picturesAt(pages, shots, 1).map((picture) => picture.pageId)).toEqual(['a']);
    const both = picturesAt(pages, shots, 3.6);
    expect(both.map((picture) => picture.pageId)).toEqual(['a', 'b']);
    expect(both[1]!.opacity).toBeGreaterThan(0.3);
    expect(both[1]!.opacity).toBeLessThan(0.7);
  });

  it('rests close to the top of the first page before there are shots', () => {
    const [picture] = picturesAt(pages, [], 0);
    expect(picture!.pageId).toBe('a');
    expect(picture!.view.target[1]).toBeCloseTo(4.8);
  });
});
