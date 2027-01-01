import type { CameraPose, CameraTemplate, EasingName } from '../types.ts';

export const VERTICAL_FOV_DEGREES = 35;
/** Between neighbouring pages, in page widths. Wide enough that their shadows do not meet. */
const PAGE_GAP = 0.35;
/** Below 1 so that a sliver of background shows past the page's end and the page reads as floating. */
const EDGE_MARGIN_RATIO = 0.8;

/**
 * Camera distance in page widths: every shot moves gently closer. Closer than about 0.6 a 2x
 * screenshot starts to be enlarged.
 */
const DISTANCE = { from: 0.75, to: 0.5 };

export interface PageSize {
  widthPx: number;
  heightPx: number;
}

/** Where the middle of a page is, in world units. */
export interface Place {
  x: number;
  y: number;
}

/** Pages side by side with their tops level. The first is on the origin. */
export function placePages(pages: readonly PageSize[]): Place[] {
  const halfHeights = pages.map((page) => page.heightPx / page.widthPx / 2);
  return halfHeights.map((half, i) => ({ x: i * (1 + PAGE_GAP), y: halfHeights[0]! - half }));
}

/** Camera state in numbers that can be blended. The aim point is in world units. */
export interface Aim {
  yaw: number;
  pitch: number;
  roll: number;
  distance: number;
  x: number;
  y: number;
}

/** World space: pages face +Z, are 1 unit wide and stand where `placePages` puts them. */
export interface CameraView extends Aim {
  position: [number, number, number];
  target: [number, number, number];
  /** Apply about the camera's local Z axis after aiming it at the target. */
  rollRadians: number;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export function mapAim(fn: (key: keyof Aim) => number): Aim {
  return {
    yaw: fn('yaw'),
    pitch: fn('pitch'),
    roll: fn('roll'),
    distance: fn('distance'),
    x: fn('x'),
    y: fn('y'),
  };
}

function aimOf(pose: CameraPose, distance: number, page: PageSize, place: Place): Aim {
  const pageHeight = page.heightPx / page.widthPx;
  const halfViewHeight = distance * Math.tan(toRadians(VERTICAL_FOV_DEGREES / 2));
  // Zero on pages shorter than the view, which keeps them vertically centred.
  const maxY = Math.max(0, pageHeight / 2 - halfViewHeight * EDGE_MARGIN_RATIO);
  const depthFromTop = pose.anchorY * pageHeight + pose.offsetY;
  return {
    yaw: pose.yawDegrees,
    pitch: pose.pitchDegrees,
    roll: pose.rollDegrees,
    distance,
    x: place.x + clamp(pose.focusX, -0.5, 0.5),
    y: place.y + clamp(pageHeight / 2 - depthFromTop, -maxY, maxY),
  };
}

function ease(easing: EasingName, progress: number): number {
  // Half linear: a full ease would nearly stop the camera at each end of a shot.
  return easing === 'linear'
    ? progress
    : (progress + progress * progress * (3 - 2 * progress)) / 2;
}

/**
 * Camera aim during one shot. Only the two ends are kept inside the page: every aim between two
 * valid ends is valid too, and limiting each frame would put a kink in the movement.
 */
export function shotAim(
  template: CameraTemplate,
  page: PageSize,
  place: Place,
): (seconds: number) => Aim {
  const from = aimOf(template.from, DISTANCE.from, page, place);
  const to = aimOf(template.to, DISTANCE.to, page, place);
  return (seconds) => {
    const progress = ease(template.easing, clamp(seconds / template.durationSeconds, 0, 1));
    return mapAim((key) => from[key] + (to[key] - from[key]) * progress);
  };
}

export function toView(aim: Aim): CameraView {
  const yaw = toRadians(aim.yaw);
  const pitch = toRadians(aim.pitch);
  const horizontal = aim.distance * Math.cos(pitch);
  return {
    ...aim,
    position: [
      aim.x + horizontal * Math.sin(yaw),
      aim.y + aim.distance * Math.sin(pitch),
      horizontal * Math.cos(yaw),
    ],
    target: [aim.x, aim.y, 0],
    rollRadians: toRadians(aim.roll),
  };
}

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}
