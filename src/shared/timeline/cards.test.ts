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
const none: VideoCards = { opening: null, closing: null };
const opening: VideoCards = { opening: text, closing: null };
const closing: VideoCards = { opening: null, closing: text };
const both: VideoCards = { opening: text, closing: text };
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
      expect(cardAt(seconds, SHOTS, none)).toBeNull();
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
    for (const seconds of frames(0, 2)) expect(cardAt(seconds, SHOTS, opening)!.opacity).toBe(1);
    const half = cardAt(2.25, SHOTS, opening)!;
    expect(half.opacity).toBeCloseTo(0.5);
    expect(cardAt(2.5, SHOTS, opening)).toBeNull();
  });

  it('brings its text in with a rise and takes it out before the page is clear', () => {
    const at = (seconds: number) => cardAt(seconds, SHOTS, opening)!;
    expect(at(0).textOpacity).toBe(0);
    expect(at(0).shiftPx).toBeGreaterThan(0);
    expect(at(1)).toMatchObject({ kind: 'opening', textOpacity: 1, shiftPx: 0 });
    expect(at(2.2).shiftPx).toBeLessThan(0);
    expect(at(2.4).textOpacity).toBe(0);
  });

  it('never jumps from one frame to the next', () => {
    let before = cardAt(0, SHOTS, opening)!;
    for (const seconds of frames(0, 3).slice(1)) {
      const now = cardAt(seconds, SHOTS, opening) ?? { opacity: 0, textOpacity: 0, shiftPx: before.shiftPx };
      expect(Math.abs(now.opacity - before.opacity)).toBeLessThan(0.11);
      expect(Math.abs(now.textOpacity - before.textOpacity)).toBeLessThan(0.17);
      expect(Math.abs(now.shiftPx - before.shiftPx)).toBeLessThan(5);
      before = { ...before, ...now };
    }
  });

  it('is shown settled while being edited, even before there are shots', () => {
    const settled = { opacity: 1, textOpacity: 1, shiftPx: 0 };
    expect(cardAt(cardStillSeconds('opening', SHOTS, opening), SHOTS, opening)).toMatchObject(settled);
  });

  it('is out of the way where the preview rests on a shot', () => {
    for (const shotStart of [0, 6]) {
      expect(cardAt(restingSeconds(shotStart, opening), SHOTS, opening)).toBeNull();
    }
    expect(restingSeconds(6, opening)).toBe(8);
    expect(cardAt(restingSeconds(0, opening), 0, opening)).toBeNull();
  });
});

describe('the closing card', () => {
  const at = (seconds: number) => cardAt(seconds, SHOTS, closing)!;

  it('adds three seconds after the shots, and both cards add five', () => {
    expect(videoSeconds(SHOTS, closing)).toBe(13);
    expect(videoSeconds(SHOTS, both)).toBe(15);
    expect(sequenceSecondsAt(9.75, SHOTS, closing)).toBe(9.75);
    expect(sequenceSecondsAt(12, SHOTS, closing)).toBe(10);
    expect(sequenceSecondsAt(12, SHOTS, both)).toBe(10);
  });

  it('comes in over the last half second of the shots and stays', () => {
    expect(cardAt(9.5, SHOTS, closing)).toBeNull();
    expect(at(9.75).opacity).toBeCloseTo(0.5);
    for (const seconds of frames(10, 13)) expect(at(seconds).opacity).toBe(1);
    // With an opening card everything is two seconds later.
    expect(cardAt(11.75, SHOTS, both)).toMatchObject({ kind: 'closing' });
    expect(cardAt(11.75, SHOTS, both)!.opacity).toBeCloseTo(0.5);
  });

  it('ends on the finished text, held for more than a second and a half', () => {
    const settled = { kind: 'closing', opacity: 1, textOpacity: 1, shiftPx: 0 };
    for (const seconds of frames(13 - 1.5, 13 - 1 / VIDEO_FPS)) expect(at(seconds)).toMatchObject(settled);
    expect(cardAt(cardStillSeconds('closing', SHOTS, both), SHOTS, both)).toMatchObject(settled);
    expect(cardAt(cardStillSeconds('closing', 0, closing), 0, closing)).toMatchObject(settled);
  });

  it('never jumps from one frame to the next', () => {
    const hidden = { opacity: 0, textOpacity: 0, shiftPx: 28 };
    let before: { opacity: number; textOpacity: number; shiftPx: number } = hidden;
    for (const seconds of frames(9, 11)) {
      const now = cardAt(seconds, SHOTS, closing) ?? hidden;
      expect(Math.abs(now.opacity - before.opacity)).toBeLessThan(0.11);
      expect(Math.abs(now.textOpacity - before.textOpacity)).toBeLessThan(0.11);
      expect(Math.abs(now.shiftPx - before.shiftPx)).toBeLessThan(3);
      before = now;
    }
  });

  it('is not drawn over the opening before there are shots', () => {
    expect(cardAt(cardStillSeconds('opening', 0, both), 0, both)).toMatchObject({ kind: 'opening' });
    expect(cardAt(restingSeconds(0, both), 0, both)).toBeNull();
    expect(cardAt(restingSeconds(0, closing), 0, closing)).toBeNull();
  });
});
