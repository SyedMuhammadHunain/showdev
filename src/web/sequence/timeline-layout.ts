/** Where each shot's block goes on the timeline. Pure. */
import type { ShotSpan } from '../../shared/timeline/index.ts';

/** The narrowest a block's own part may be, with its name and buttons still readable. */
export const MIN_BLOCK_REM = 9;

export interface Block {
  leftPercent: number;
  widthPercent: number;
  /** The parts shared with the block before and after, during a dissolve. */
  inPercent: number;
  outPercent: number;
}

export interface TimelineLayout {
  blocks: Block[];
  /** A track narrower than this scrolls, rather than squeeze its blocks. */
  minWidthRem: number;
}

export function timelineLayout(spans: readonly ShotSpan[]): TimelineLayout {
  const total = spans.at(-1)?.endSeconds ?? 0;
  if (total === 0) return { blocks: [], minWidthRem: 0 };
  const percent = (seconds: number) => (seconds / total) * 100;
  let minWidthRem = 0;
  const blocks = spans.map((span, i) => {
    const length = span.endSeconds - span.startSeconds;
    const out = spans[i + 1]?.dissolveSeconds ?? 0;
    const clear = length - span.dissolveSeconds - out;
    minWidthRem = Math.max(minWidthRem, (total / clear) * MIN_BLOCK_REM);
    return {
      leftPercent: percent(span.startSeconds),
      widthPercent: percent(length),
      inPercent: percent(span.dissolveSeconds),
      outPercent: percent(out),
    };
  });
  return { blocks, minWidthRem };
}

export function playheadPercent(seconds: number, totalSeconds: number): number {
  return totalSeconds > 0 ? Math.min(100, (seconds / totalSeconds) * 100) : 0;
}
