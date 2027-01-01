import { describe, expect, it } from 'vitest';
import { shotSpans, totalSeconds } from './index.ts';

const pages = ['a', 'b'].map((id) => ({ id, widthPx: 2880, heightPx: 1800 }));
const shot = (pageId: string, n: number) => ({ id: `s${n}`, templateId: 'top-left', pageId });

describe('the stretch of the video each shot has', () => {
  it('is all of it for one shot', () => {
    expect(shotSpans([shot('a', 1)], pages)).toEqual([
      { startSeconds: 0, endSeconds: 4, moveSeconds: 0, dissolveSeconds: 0 },
    ]);
    expect(shotSpans([], pages)).toEqual([]);
  });

  it('includes the camera move to it on the same page', () => {
    const shots = [shot('a', 1), shot('a', 2)];
    const [first, second] = shotSpans(shots, pages);
    expect(second!.startSeconds).toBe(first!.endSeconds);
    expect(second!.moveSeconds).toBeGreaterThanOrEqual(1);
    expect(second!.endSeconds - second!.startSeconds).toBeCloseTo(4 + second!.moveSeconds);
    expect(second!.endSeconds).toBeCloseTo(totalSeconds(shots, pages));
  });

  it('overlaps the shot before by the dissolve to another page', () => {
    const [first, second] = shotSpans([shot('a', 1), shot('b', 2)], pages);
    expect(second!.dissolveSeconds).toBeCloseTo(0.8);
    expect(first!.endSeconds - second!.startSeconds).toBeCloseTo(0.8);
    expect(second!.moveSeconds).toBe(0);
    expect(second!.endSeconds).toBeCloseTo(7.2);
  });
});
