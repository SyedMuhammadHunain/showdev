import type { Group, PerspectiveCamera } from 'three';
import { momentAt, type CameraView } from '../../shared/timeline/index.ts';
import type { CapturedPage, Shot } from '../../shared/types.ts';

type View = Pick<CameraView, 'position' | 'target' | 'rollRadians'>;

/** Close three-quarter view of the top of the page. */
function restingView(heightUnits: number): View {
  const targetY = Math.max(0, heightUnits / 2 - 0.2);
  const yaw = -0.2;
  const pitch = 0.09;
  const distance = 0.75;
  return {
    position: [
      distance * Math.sin(yaw) * Math.cos(pitch),
      targetY + distance * Math.sin(pitch),
      distance * Math.cos(yaw) * Math.cos(pitch),
    ],
    target: [0, targetY, 0],
    rollRadians: 0,
  };
}

/** One page to draw, and from where. */
export interface Picture {
  pageId: string;
  view: View;
  /** 1 for the first picture; for one drawn over it, how much it has taken over. */
  opacity: number;
}

/** What is on screen at `seconds`: one page, or two while one dissolves into the other. */
export function picturesAt(
  pages: readonly CapturedPage[],
  shots: readonly Shot[],
  seconds: number,
): Picture[] {
  const first = pages[0]!;
  const moment = momentAt(shots, pages, seconds);
  if (!moment) {
    const view = restingView(first.heightPx / first.widthPx);
    return [{ pageId: first.id, view, opacity: 1 }];
  }
  const { take, incoming } = moment;
  const under = { ...take, opacity: 1 };
  return incoming ? [under, { ...incoming, opacity: incoming.mix }] : [under];
}

/**
 * For each page, how high above its middle the camera aims at `seconds`, or null when the page is
 * not on screen. Only pages on screen need their full-size pictures.
 */
export function aimHeights(
  pages: readonly CapturedPage[],
  shots: readonly Shot[],
  seconds: number,
): (number | null)[] {
  const pictures = picturesAt(pages, shots, seconds);
  return pages.map(({ id }) => {
    const picture = pictures.find(({ pageId }) => pageId === id);
    return picture ? picture.view.target[1] : null;
  });
}

function aimCamera(camera: PerspectiveCamera, view: View): void {
  camera.position.set(...view.position);
  camera.up.set(0, 1, 0);
  camera.lookAt(...view.target);
  camera.rotateZ(view.rollRadians);
}

interface FrameTargets {
  camera: PerspectiveCamera;
  pivot: Group;
  content: Group;
}

/** Positions camera and page for `view` at `seconds`. Pure with respect to its arguments. */
export function applyView(
  { camera, pivot, content }: FrameTargets,
  view: View,
  seconds: number,
): void {
  aimCamera(camera, view);

  // Drift pivots on the focus point: pivoting on the centre of a tall page would swing its ends far.
  const [x, y] = view.target;
  const wave = (periodSeconds: number, phase: number) =>
    Math.sin((seconds / periodSeconds) * Math.PI * 2 + phase);
  pivot.position.set(x, y + 0.006 * wave(6, 0), 0);
  pivot.rotation.set(0.012 * wave(7, 1.3), 0.018 * wave(9, 0.4), 0);
  content.position.set(-x, -y, 0);
}
