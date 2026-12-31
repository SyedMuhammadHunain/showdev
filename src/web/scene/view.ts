import type { Group, PerspectiveCamera } from 'three';
import { viewAt, type CameraView } from '../../shared/timeline/index.ts';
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

/** Where the camera is at `seconds`, before drift. */
export function cameraFor(page: CapturedPage, shots: readonly Shot[], seconds: number): View {
  return viewAt(shots, page, seconds) ?? restingView(page.heightPx / page.widthPx);
}

interface FrameTargets {
  camera: PerspectiveCamera;
  pivot: Group;
  content: Group;
}

/** Positions camera and page for `seconds`. Pure with respect to its arguments. */
export function applyView(
  { camera, pivot, content }: FrameTargets,
  page: CapturedPage,
  shots: readonly Shot[],
  seconds: number,
): void {
  const view = cameraFor(page, shots, seconds);
  camera.position.set(...view.position);
  camera.up.set(0, 1, 0);
  camera.lookAt(...view.target);
  camera.rotateZ(view.rollRadians);

  // Drift pivots on the focus point: pivoting on the centre of a tall page would swing its ends far.
  const [x, y] = view.target;
  const wave = (periodSeconds: number, phase: number) =>
    Math.sin((seconds / periodSeconds) * Math.PI * 2 + phase);
  pivot.position.set(x, y + 0.006 * wave(6, 0), 0);
  pivot.rotation.set(0.012 * wave(7, 1.3), 0.018 * wave(9, 0.4), 0);
  content.position.set(-x, -y, 0);
}
