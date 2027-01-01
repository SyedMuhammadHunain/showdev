import { describe, expect, it } from 'vitest';
import { VIDEO_FPS } from '../config.ts';
import {
  cardAt,
  cardSeconds,
  cardStillSeconds,
  restingSeconds,
  sequenceSecondsAt,
  videoSeconds,
  type VideoCards,
} from './cards.ts';

const text = { title: 'Harbour Notes', line: 'Ada Quill' };
const none: VideoCards = { opening: null };
const opening: VideoCards = { opening: text };
const SHOTS = 10;

const frames = (from: number, to: number) =>
  Array.from({ length: Math.round((to - from) * VIDEO_FPS) + 1 }, (_, i) => from + i / VIDEO_FPS);

describe('without cards', () => {
  it('leaves time as it was', () => {
    expect(cardSeconds(none)).toBe(0);
    expect(videoSeconds(SHOTS, none)).toBe(SHOTS);
    expect(videoSeconds(0, none)).toBe(0);
    for (const seconds of [0, 1.5, 9.9]) {
      expect(sequenceSecondsAt(seconds, SHOTS, none)).toBe(seconds);
      expect(cardAt(seconds, none)).toBeNull();
    }
    expect(restingSeconds(0, none)).toBe(0);
    expect(restingSeconds(6, none)).toBe(6);
  });
});

describe('the opening card', () => {
  it('adds two seconds before the shots', () => {
    expect(videoSeconds(SHOTS, opening)).toBe(12);
    expect(sequenceSecondsAt(0, SHOTS, opening)).toBe(0);
    expect(sequenceSecondsAt(2, SHOTS, opening)).toBe(0);
    expect(sequenceSecondsAt(2.25, SHOTS, opening)).toBeCloseTo(0.25);
    expect(sequenceSecondsAt(12, SHOTS, opening)).toBe(10);
  });

  it('covers the page for two seconds, then dissolves over half a second of the first shot', () => {
    for (const seconds of frames(0, 2)) expect(cardAt(seconds, opening)!.opacity).toBe(1);
    const half = cardAt(2.25, opening)!;
    expect(half.opacity).toBeCloseTo(0.5);
    expect(cardAt(2.5, opening)).toBeNull();
  });

  it('brings its text in with a rise and takes it out before the page is clear', () => {
    const at = (seconds: number) => cardAt(seconds, opening)!;
    expect(at(0).textOpacity).toBe(0);
    expect(at(0).shiftPx).toBeGreaterThan(0);
    expect(at(1)).toMatchObject({ kind: 'opening', textOpacity: 1, shiftPx: 0 });
    expect(at(2.2).shiftPx).toBeLessThan(0);
    expect(at(2.4).textOpacity).toBe(0);
  });

  it('never jumps from one frame to the next', () => {
    let before = cardAt(0, opening)!;
    for (const seconds of frames(0, 3).slice(1)) {
      const now = cardAt(seconds, opening) ?? { opacity: 0, textOpacity: 0, shiftPx: before.shiftPx };
      expect(Math.abs(now.opacity - before.opacity)).toBeLessThan(0.11);
      expect(Math.abs(now.textOpacity - before.textOpacity)).toBeLessThan(0.17);
      expect(Math.abs(now.shiftPx - before.shiftPx)).toBeLessThan(5);
      before = { ...before, ...now };
    }
  });

  it('is shown settled while being edited, even before there are shots', () => {
    const settled = { opacity: 1, textOpacity: 1, shiftPx: 0 };
    expect(cardAt(cardStillSeconds(), opening)).toMatchObject(settled);
  });

  it('is out of the way where the preview rests on a shot', () => {
    for (const shotStart of [0, 6]) {
      expect(cardAt(restingSeconds(shotStart, opening), opening)).toBeNull();
    }
    expect(restingSeconds(6, opening)).toBe(8);
    expect(cardAt(restingSeconds(0, opening), opening)).toBeNull();
  });
});
