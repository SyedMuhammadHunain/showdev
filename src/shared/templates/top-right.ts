import { SHOT_DURATION_SECONDS } from '../config.ts';
import type { CameraTemplate } from '../types.ts';

export const topRight: CameraTemplate = {
  id: 'top-right',
  name: 'Top-right start',
  description: 'Starts close on the top-right corner, then swings across to the left.',
  durationSeconds: SHOT_DURATION_SECONDS,
  easing: 'easeInOut',
  from: {
    yawDegrees: 34,
    pitchDegrees: 22,
    rollDegrees: 11,
    focusX: 0.22,
    anchorY: 0,
    offsetY: 0.2,
  },
  to: {
    yawDegrees: -16,
    pitchDegrees: 6,
    rollDegrees: -3,
    focusX: -0.02,
    anchorY: 0,
    offsetY: 0.75,
  },
};
