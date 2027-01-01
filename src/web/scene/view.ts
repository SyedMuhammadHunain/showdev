import { Box3, Frustum, Matrix4, PerspectiveCamera, Vector3, type Group } from 'three';
import { VIDEO_HEIGHT_PX, VIDEO_WIDTH_PX } from '../../shared/config.ts';
import {
  placePages,
  VERTICAL_FOV_DEGREES,
  viewAt,
  type CameraView,
} from '../../shared/timeline/index.ts';
import type { CapturedPage, Shot } from '../../shared/types.ts';
import { REACH } from './tile-store.ts';

type View = Pick<CameraView, 'position' | 'target' | 'rollRadians'>;

/** Room around a page for its shadow and drift, in page widths. */
const SIGHT_MARGIN = 0.16;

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

/** Where the camera is at `seconds`, before drift. */
export function cameraFor(
  pages: readonly CapturedPage[],
  shots: readonly Shot[],
  seconds: number,
): View {
  const first = pages[0]!;
  return viewAt(shots, pages, seconds) ?? restingView(first.heightPx / first.widthPx);
}

function aimCamera(camera: PerspectiveCamera, view: View): void {
  camera.position.set(...view.position);
  camera.up.set(0, 1, 0);
  camera.lookAt(...view.target);
  camera.rotateZ(view.rollRadians);
}

const probe = new PerspectiveCamera(VERTICAL_FOV_DEGREES, VIDEO_WIDTH_PX / VIDEO_HEIGHT_PX);

/**
 * For each page, how high above its middle the camera aims at `seconds`, or null when the page is
 * out of sight. Only pages in sight need their full-size pictures.
 */
export function aimHeights(
  pages: readonly CapturedPage[],
  shots: readonly Shot[],
  seconds: number,
): (number | null)[] {
  const view = cameraFor(pages, shots, seconds);
  aimCamera(probe, view);
  probe.updateMatrixWorld();
  const frustum = new Frustum().setFromProjectionMatrix(
    new Matrix4().multiplyMatrices(probe.projectionMatrix, probe.matrixWorldInverse),
  );
  return placePages(pages).map(({ x, y }, i) => {
    const page = pages[i]!;
    const halfWidth = 0.5 + SIGHT_MARGIN;
    const halfHeight = page.heightPx / page.widthPx / 2 + SIGHT_MARGIN;
    // Only the part level with the aim: the test overrates boxes that are far taller than the view.
    const bottom = Math.max(y - halfHeight, view.target[1] - REACH);
    const top = Math.min(y + halfHeight, view.target[1] + REACH);
    const box = new Box3(
      new Vector3(x - halfWidth, bottom, -SIGHT_MARGIN),
      new Vector3(x + halfWidth, top, SIGHT_MARGIN),
    );
    return bottom < top && frustum.intersectsBox(box) ? view.target[1] - y : null;
  });
}

interface FrameTargets {
  camera: PerspectiveCamera;
  pivot: Group;
  content: Group;
}

/** Positions camera and pages for `seconds`. Pure with respect to its arguments. */
export function applyView(
  { camera, pivot, content }: FrameTargets,
  pages: readonly CapturedPage[],
  shots: readonly Shot[],
  seconds: number,
): void {
  const view = cameraFor(pages, shots, seconds);
  aimCamera(camera, view);

  // Drift pivots on the focus point: pivoting on the centre of a tall page would swing its ends far.
  const [x, y] = view.target;
  const wave = (periodSeconds: number, phase: number) =>
    Math.sin((seconds / periodSeconds) * Math.PI * 2 + phase);
  pivot.position.set(x, y + 0.006 * wave(6, 0), 0);
  pivot.rotation.set(0.012 * wave(7, 1.3), 0.018 * wave(9, 0.4), 0);
  content.position.set(-x, -y, 0);
}
