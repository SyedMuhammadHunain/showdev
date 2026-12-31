import type { CameraPose } from '../../shared/types.ts';

const HALF_WIDTH = 0.5;
const HALF_HEIGHT = 0.34;
const EYE_DISTANCE = 2;
const SCALE = 40;

/** Still sketch of a template's first frame: the tilted page and the point the camera looks at. */
export function PoseHint({ pose }: { pose: CameraPose }) {
  const corners = [
    project(-HALF_WIDTH, HALF_HEIGHT, pose),
    project(HALF_WIDTH, HALF_HEIGHT, pose),
    project(HALF_WIDTH, -HALF_HEIGHT, pose),
    project(-HALF_WIDTH, -HALF_HEIGHT, pose),
  ];
  const anchor = Math.min(1, Math.max(0, pose.anchorY + pose.offsetY));
  const focus = project(
    Math.min(HALF_WIDTH, Math.max(-HALF_WIDTH, pose.focusX)) * 0.7,
    (0.5 - anchor) * HALF_HEIGHT * 1.4,
    pose,
  );

  return (
    <svg className="pose-hint" viewBox="-28 -20 56 40" aria-hidden="true" focusable="false">
      <polygon points={corners.map((point) => point.join(',')).join(' ')} />
      <circle cx={focus[0]} cy={focus[1]} r="3" />
    </svg>
  );
}

function project(x: number, y: number, pose: CameraPose): [number, number] {
  const yaw = toRadians(pose.yawDegrees);
  const pitch = toRadians(pose.pitchDegrees);
  const roll = toRadians(pose.rollDegrees);

  const turnedX = x * Math.cos(yaw);
  const turnedZ = x * Math.sin(yaw);
  const tiltedY = y * Math.cos(pitch) - turnedZ * Math.sin(pitch);
  const towardsEye = y * Math.sin(pitch) + turnedZ * Math.cos(pitch);
  const scale = (SCALE * EYE_DISTANCE) / (EYE_DISTANCE - towardsEye);

  // Screen y points down, the page's y points up.
  return [
    (turnedX * Math.cos(roll) - tiltedY * Math.sin(roll)) * scale,
    -(turnedX * Math.sin(roll) + tiltedY * Math.cos(roll)) * scale,
  ];
}

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}
