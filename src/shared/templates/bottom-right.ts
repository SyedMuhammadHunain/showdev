import { SHOT_DURATION_SECONDS } from '../config.ts';
import type { CameraTemplate } from '../types.ts';

export const bottomRight: CameraTemplate = {
  id: 'bottom-right',
  name: 'Bottom-right start',
  description: 'Starts close on the bottom-right corner looking up, then rises and swings to the left.',
  durationSeconds: SHOT_DURATION_SECONDS,
  easing: 'easeInOut',
  from: {
    yawDegrees: 34,
    pitchDegrees: -22,
    rollDegrees: -11,
    focusX: 0.22,
    anchorY: 1,
    offsetY: -0.2,
  },
  to: {
    yawDegrees: -16,
    pitchDegrees: -4,
    rollDegrees: 3,
    focusX: -0.02,
    anchorY: 1,
    offsetY: -0.75,
  },
};
