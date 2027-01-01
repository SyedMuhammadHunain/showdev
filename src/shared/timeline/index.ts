import { VIDEO_FPS } from '../config.ts';
import { findTemplate } from '../templates/index.ts';
import type { CameraTemplate, Shot } from '../types.ts';
import { depthBelow, detourAt } from './detour.ts';
import {
  clamp,
  mapAim,
  placePages,
  shotAim,
  toView,
  type Aim,
  type CameraView,
  type PageSize,
} from './view.ts';

export { placePages, VERTICAL_FOV_DEGREES } from './view.ts';
export type { CameraView, PageSize } from './view.ts';

/** A page a shot can name. */
export type ScenePage = PageSize & { id: string };

const MIN_TRANSITION_SECONDS = 1;
const MAX_TRANSITION_SECONDS = 2.5;
/** Travel, in page widths, up to which a transition is shortest and from which it is longest. */
const NEAR_TRAVEL = 1.5;
const FAR_TRAVEL = 8;
/** Absorbs rounding, so that a time of frame / fps on a boundary lands after it. */
const TOLERANCE_SECONDS = 1e-9;

interface Segment {
  shotIndex: number;
  isTransition: boolean;
  startSeconds: number;
  durationSeconds: number;
  aimAt(localSeconds: number): Aim;
}

function templateOf(shot: Shot): CameraTemplate {
  const template = findTemplate(shot.templateId);
  if (!template) throw new Error(`Unknown camera template: ${shot.templateId}`);
  return template;
}

/** Shots joined by transitions, in playing order. */
function segmentsOf(shots: readonly Shot[], pages: readonly ScenePage[]): Segment[] {
  const places = placePages(pages);
  const bottoms = pages.map((page, i) => places[i]!.y - page.heightPx / page.widthPx / 2);
  let previousPage = 0;
  const segments: Segment[] = [];
  let startSeconds = 0;
  const append = (segment: Omit<Segment, 'startSeconds'>) => {
    segments.push({ ...segment, startSeconds });
    startSeconds += segment.durationSeconds;
  };
  shots.forEach((shot, shotIndex) => {
    const template = templateOf(shot);
    const { durationSeconds } = template;
    const index = pages.findIndex((page) => page.id === shot.pageId);
    if (index < 0) throw new Error(`Unknown page: ${shot.pageId}`);
    const aimAt = shotAim(template, pages[index]!, places[index]!);
    const previous = segments.at(-1);
    if (previous) {
      // The lowest height every page from here to there still reaches.
      const crossed = bottoms.slice(Math.min(previousPage, index), Math.max(previousPage, index) + 1);
      const flight = transition(previous, aimAt, Math.max(...crossed));
      append({ shotIndex, isTransition: true, ...flight });
    }
    previousPage = index;
    append({ shotIndex, isTransition: false, durationSeconds, aimAt });
  });
  return segments;
}

/** Leaves the previous shot, and joins the next, at the speed the camera has there. */
function transition(previous: Segment, next: (seconds: number) => Aim, crossingBottom: number) {
  const step = 1e-4;
  const end = previous.durationSeconds;
  const from = previous.aimAt(end);
  const to = next(0);
  const beforeEnd = previous.aimAt(end - step);
  const afterStart = next(step);

  const travel = Math.hypot(to.x - from.x, to.y - from.y);
  const share = clamp((travel - NEAR_TRAVEL) / (FAR_TRAVEL - NEAR_TRAVEL), 0, 1);
  const depths: [number, number] = [depthBelow(from, crossingBottom), depthBelow(to, crossingBottom)];
  // A detour needs all the time there is.
  const length = Math.max(share, ...depths);
  const wanted =
    MIN_TRANSITION_SECONDS + (MAX_TRANSITION_SECONDS - MIN_TRANSITION_SECONDS) * length;
  // Whole frames, so that shots start exactly on one.
  const durationSeconds = Math.round(wanted * VIDEO_FPS) / VIDEO_FPS;

  const aimAt = (seconds: number): Aim => {
    const t = clamp(seconds / durationSeconds, 0, 1);
    return mapAim((key) => {
      const leaving = ((from[key] - beforeEnd[key]) / step) * durationSeconds;
      const joining = ((afterStart[key] - to[key]) / step) * durationSeconds;
      // Cubic Hermite curve.
      return (
        detourAt(key, t, from, to, depths) +
        from[key] * (2 * t ** 3 - 3 * t ** 2 + 1) +
        leaving * (t ** 3 - 2 * t ** 2 + t) +
        to[key] * (3 * t ** 2 - 2 * t ** 3) +
        joining * (t ** 3 - t ** 2)
      );
    });
  };
  return { durationSeconds, aimAt };
}

function segmentAt(segments: readonly Segment[], seconds: number): Segment | undefined {
  return segments.findLast(
    (segment, i) => i === 0 || seconds >= segment.startSeconds - TOLERANCE_SECONDS,
  );
}

export function totalSeconds(shots: readonly Shot[], pages: readonly ScenePage[]): number {
  const last = segmentsOf(shots, pages).at(-1);
  return last ? last.startSeconds + last.durationSeconds : 0;
}

export function frameCount(shots: readonly Shot[], pages: readonly ScenePage[], fps: number): number {
  return Math.round(totalSeconds(shots, pages) * fps);
}

/** When the shot itself begins, after the transition into it. */
export function shotStartSeconds(shots: readonly Shot[], pages: readonly ScenePage[], index: number): number {
  const segment = segmentsOf(shots, pages).find((s) => s.shotIndex === index && !s.isTransition);
  return segment?.startSeconds ?? 0;
}

/** The shot on screen, or the one being flown to. -1 without shots. */
export function shotIndexAt(shots: readonly Shot[], pages: readonly ScenePage[], seconds: number): number {
  return segmentAt(segmentsOf(shots, pages), seconds)?.shotIndex ?? -1;
}

/** Camera at `seconds` into the sequence. Pure: same input, same frame. */
export function viewAt(
  shots: readonly Shot[],
  pages: readonly ScenePage[],
  seconds: number,
): CameraView | null {
  const segment = segmentAt(segmentsOf(shots, pages), seconds);
  return segment ? toView(segment.aimAt(seconds - segment.startSeconds)) : null;
}
