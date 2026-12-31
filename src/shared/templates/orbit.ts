import { SHOT_DURATION_SECONDS } from '../config.ts';
import type { CameraTemplate } from '../types.ts';

export const orbit: CameraTemplate = {
  id: 'orbit',
  name: 'Orbit',
  description: 'Circles the floating page from its left side round to its right.',
  durationSeconds: SHOT_DURATION_SECONDS,
  easing: 'linear',
  from: {
    yawDegrees: -32,
    pitchDegrees: 13,
    rollDegrees: -5,
    focusX: 0,
    anchorY: 0.3,
    offsetY: -0.2,
  },
  to: {
    yawDegrees: 32,
    pitchDegrees: 3,
    rollDegrees: 5,
    focusX: 0,
    anchorY: 0.3,
    offsetY: 0.2,
  },
};
