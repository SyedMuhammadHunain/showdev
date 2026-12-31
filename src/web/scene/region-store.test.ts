import { describe, expect, it } from 'vitest';
import { LOOP_FRAMES, VIDEO_FPS } from '../../shared/config.ts';
import { frameAt } from './region-store.ts';

describe('frameAt', () => {
  it('shows every recorded frame once per loop, then starts over', () => {
    for (let frame = 0; frame < LOOP_FRAMES * 3; frame += 1) {
      expect(frameAt(frame / VIDEO_FPS)).toBe(frame % LOOP_FRAMES);
    }
  });
});
