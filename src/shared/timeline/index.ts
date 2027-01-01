import { VIDEO_FPS } from '../config.ts';
import { findTemplate } from '../templates/index.ts';
import type { CameraTemplate, Shot } from '../types.ts';
import { clamp, mapAim, shotAim, toView, type Aim, type CameraView, type PageSize } from './view.ts';

export { VERTICAL_FOV_DEGREES } from './view.ts';
export type { CameraView, PageSize } from './view.ts';

/** A page a shot can name. */
export type ScenePage = PageSize & { id: string };

const MIN_TRANSITION_SECONDS = 1;
const MAX_TRANSITION_SECONDS = 2.5;
/** Travel, in page widths, up to which a transition is shortest and from which it is longest. */
const NEAR_TRAVEL = 1.5;
const FAR_TRAVEL = 8;
const DISSOLVE_SECONDS = 0.8;
/** Absorbs rounding, so that a time of frame / fps on a boundary lands after it. */
const TOLERANCE_SECONDS = 1e-9;

/** A stretch of one shot, or of the flight to it. */
interface Segment {
  shotIndex: number;
  pageId: string;
  isTransition: boolean;
  startSeconds: number;
  durationSeconds: number;
  /** For how long at the start the segment before is still running, on another page. */
  dissolveSeconds: number;
  aimAt(localSeconds: number): Aim;
}

function templateOf(shot: Shot): CameraTemplate {
  const template = findTemplate(shot.templateId);
  if (!template) throw new Error(`Unknown camera template: ${shot.templateId}`);
  return template;
}

/**
 * How long the change from one page to another takes, in whole frames. No more than half of either
 * shot, so that no more than two pages are ever on screen.
 */
export function dissolveSeconds(outgoingSeconds: number, incomingSeconds: number): number {
  const longest = Math.min(DISSOLVE_SECONDS, outgoingSeconds / 2, incomingSeconds / 2);
  return Math.floor(longest * VIDEO_FPS + TOLERANCE_SECONDS) / VIDEO_FPS;
}

/** Shots in playing order: joined by flights on one page, overlapping from one page to another. */
function segmentsOf(shots: readonly Shot[], pages: readonly ScenePage[]): Segment[] {
  const segments: Segment[] = [];
  let endSeconds = 0;
  const append = (segment: Omit<Segment, 'startSeconds'>) => {
    const startSeconds = endSeconds - segment.dissolveSeconds;
    segments.push({ ...segment, startSeconds });
    endSeconds = startSeconds + segment.durationSeconds;
  };
  shots.forEach((shot, shotIndex) => {
    const template = templateOf(shot);
    const { durationSeconds } = template;
    const { pageId } = shot;
    const page = pages.find(({ id }) => id === pageId);
    if (!page) throw new Error(`Unknown page: ${pageId}`);
    const aimAt = shotAim(template, page);
    const previous = segments.at(-1);
    let dissolve = 0;
    if (previous?.pageId === pageId) {
      const flight = transition(previous, aimAt);
      append({ shotIndex, pageId, isTransition: true, dissolveSeconds: 0, ...flight });
    } else if (previous) {
      dissolve = dissolveSeconds(previous.durationSeconds, durationSeconds);
    }
    const isTransition = false;
    append({ shotIndex, pageId, isTransition, durationSeconds, dissolveSeconds: dissolve, aimAt });
  });
  return segments;
}

/** Leaves the previous shot, and joins the next, at the speed the camera has there. */
function transition(previous: Segment, next: (seconds: number) => Aim) {
  const step = 1e-4;
  const end = previous.durationSeconds;
  const from = previous.aimAt(end);
  const to = next(0);
  const beforeEnd = previous.aimAt(end - step);
  const afterStart = next(step);

  const travel = Math.hypot(to.x - from.x, to.y - from.y);
  const share = clamp((travel - NEAR_TRAVEL) / (FAR_TRAVEL - NEAR_TRAVEL), 0, 1);
  const wanted = MIN_TRANSITION_SECONDS + (MAX_TRANSITION_SECONDS - MIN_TRANSITION_SECONDS) * share;
  // Whole frames, so that shots start exactly on one.
  const durationSeconds = Math.round(wanted * VIDEO_FPS) / VIDEO_FPS;

  const aimAt = (seconds: number): Aim => {
    const t = clamp(seconds / durationSeconds, 0, 1);
    return mapAim((key) => {
      const leaving = ((from[key] - beforeEnd[key]) / step) * durationSeconds;
      const joining = ((afterStart[key] - to[key]) / step) * durationSeconds;
      // Cubic Hermite curve.
      return (
        from[key] * (2 * t ** 3 - 3 * t ** 2 + 1) +
        leaving * (t ** 3 - 2 * t ** 2 + t) +
        to[key] * (3 * t ** 2 - 2 * t ** 3) +
        joining * (t ** 3 - t ** 2)
      );
    });
  };
  return { durationSeconds, aimAt };
}

/** The last segment to have started by `seconds`, or -1 without any. */
function segmentIndexAt(segments: readonly Segment[], seconds: number): number {
  const index = segments.findLastIndex(
    (segment) => seconds >= segment.startSeconds - TOLERANCE_SECONDS,
  );
  return segments.length > 0 ? Math.max(0, index) : -1;
}

export function totalSeconds(shots: readonly Shot[], pages: readonly ScenePage[]): number {
  const last = segmentsOf(shots, pages).at(-1);
  return last ? last.startSeconds + last.durationSeconds : 0;
}

export function frameCount(shots: readonly Shot[], pages: readonly ScenePage[], fps: number): number {
  return Math.round(totalSeconds(shots, pages) * fps);
}

/** From when the shot itself is on screen alone, after the flight or dissolve into it. */
export function shotStartSeconds(shots: readonly Shot[], pages: readonly ScenePage[], index: number): number {
  const segment = segmentsOf(shots, pages).find((s) => s.shotIndex === index && !s.isTransition);
  return segment ? segment.startSeconds + segment.dissolveSeconds : 0;
}

/** What of the video belongs to one shot, with the way to it. */
export interface ShotSpan {
  startSeconds: number;
  endSeconds: number;
  /** The flight from the shot before, on the same page. */
  moveSeconds: number;
  /** The overlap with the shot before, on another page. */
  dissolveSeconds: number;
}

/** One span for each shot, in playing order. */
export function shotSpans(shots: readonly Shot[], pages: readonly ScenePage[]): ShotSpan[] {
  const segments = segmentsOf(shots, pages);
  return shots.map((_, shotIndex) => {
    const own = segments.filter((segment) => segment.shotIndex === shotIndex);
    const [first] = own;
    const last = own.at(-1)!;
    return {
      startSeconds: first!.startSeconds,
      endSeconds: last.startSeconds + last.durationSeconds,
      moveSeconds: first!.isTransition ? first!.durationSeconds : 0,
      dissolveSeconds: first!.dissolveSeconds,
    };
  });
}

/** The shot on screen, or the one being flown or dissolved to. -1 without shots. */
export function shotIndexAt(shots: readonly Shot[], pages: readonly ScenePage[], seconds: number): number {
  const segments = segmentsOf(shots, pages);
  return segments[segmentIndexAt(segments, seconds)]?.shotIndex ?? -1;
}

/** One page as one camera sees it. */
export interface Take {
  pageId: string;
  view: CameraView;
}

export interface Moment {
  take: Take;
  /** Set during a dissolve: the next page, and how much of the picture it has, from 0 to 1. */
  incoming: (Take & { mix: number }) | null;
}

function takeAt(segment: Segment, seconds: number): Take {
  return { pageId: segment.pageId, view: toView(segment.aimAt(seconds - segment.startSeconds)) };
}

/** What is filmed at `seconds` into the sequence. Pure: same input, same frame. */
export function momentAt(
  shots: readonly Shot[],
  pages: readonly ScenePage[],
  seconds: number,
): Moment | null {
  const segments = segmentsOf(shots, pages);
  const index = segmentIndexAt(segments, seconds);
  const segment = segments[index];
  if (!segment) return null;
  const local = seconds - segment.startSeconds;
  if (local >= segment.dissolveSeconds - TOLERANCE_SECONDS) {
    return { take: takeAt(segment, seconds), incoming: null };
  }
  // One frame on, so that the first and last frames of the dissolve already differ from the shots.
  const frame = 1 / VIDEO_FPS;
  const t = clamp((local + frame) / (segment.dissolveSeconds + frame), 0, 1);
  return {
    take: takeAt(segments[index - 1]!, seconds),
    incoming: { ...takeAt(segment, seconds), mix: t * t * (3 - 2 * t) },
  };
}

/** Camera at `seconds` into the sequence; during a dissolve, the one still leaving. */
export function viewAt(
  shots: readonly Shot[],
  pages: readonly ScenePage[],
  seconds: number,
): CameraView | null {
  return momentAt(shots, pages, seconds)?.take.view ?? null;
}
