import { describe, expect, it } from 'vitest';
import { shotSpans } from '../../shared/timeline/index.ts';
import { MIN_BLOCK_REM, playheadPercent, timelineLayout } from './timeline-layout.ts';

const pages = ['a', 'b'].map((id) => ({ id, widthPx: 2880, heightPx: 1800 }));
const layoutOf = (...pageIds: string[]) =>
  timelineLayout(
    shotSpans(
      pageIds.map((pageId, n) => ({ id: `s${n}`, templateId: 'top-left', pageId })),
      pages,
    ),
  );

describe('timeline widths', () => {
  it('give one shot the whole track', () => {
    const { blocks } = layoutOf('a');
    expect(blocks).toEqual([
      { leftPercent: 0, widthPercent: 100, inPercent: 0, outPercent: 0 },
    ]);
  });

  it('are each shot’s share of the video, overlapping by the dissolve’s true length', () => {
    const [first, second] = layoutOf('a', 'b').blocks;
    expect(first!.widthPercent).toBeCloseTo((4 / 7.2) * 100);
    expect(second!.leftPercent).toBeCloseTo((3.2 / 7.2) * 100);
    expect(second!.leftPercent + second!.widthPercent).toBeCloseTo(100);
    expect(first!.outPercent).toBeCloseTo((0.8 / 7.2) * 100);
    expect(second!.inPercent).toBeCloseTo((0.8 / 7.2) * 100);
  });

  it('ask for a track long enough that every block of twelve stays readable', () => {
    const { blocks, minWidthRem } = layoutOf(...'aabbaabbaabb'.split(''));
    for (const { widthPercent, inPercent, outPercent } of blocks) {
      const clearRem = ((widthPercent - inPercent - outPercent) / 100) * minWidthRem;
      expect(clearRem).toBeGreaterThanOrEqual(MIN_BLOCK_REM - 1e-6);
    }
  });

  it('are nothing without shots', () => {
    expect(layoutOf()).toEqual({ blocks: [], minWidthRem: 0 });
  });

  it('place the playing position along the track', () => {
    expect(playheadPercent(2, 8)).toBe(25);
    expect(playheadPercent(9, 8)).toBe(100);
    expect(playheadPercent(0, 0)).toBe(0);
  });
});
