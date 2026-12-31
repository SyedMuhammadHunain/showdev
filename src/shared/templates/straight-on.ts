import { SHOT_DURATION_SECONDS } from '../config.ts';
import type { CameraTemplate } from '../types.ts';

export const straightOn: CameraTemplate = {
  id: 'straight-on',
  name: 'Straight on',
  description: 'Turns from an angle until the top of the page almost faces you.',
  durationSeconds: SHOT_DURATION_SECONDS,
  easing: 'easeInOut',
  from: {
    yawDegrees: -24,
    pitchDegrees: 16,
    rollDegrees: -8,
    focusX: 0,
    anchorY: 0,
    offsetY: 0.55,
  },
  to: {
    yawDegrees: 8,
    pitchDegrees: 3,
    rollDegrees: 1,
    focusX: 0,
    anchorY: 0,
    offsetY: 0.4,
  },
};
