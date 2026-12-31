import type { CameraTemplate } from '../types.ts';
import { bottomLeft } from './bottom-left.ts';
import { bottomRight } from './bottom-right.ts';
import { orbit } from './orbit.ts';
import { straightOn } from './straight-on.ts';
import { topLeft } from './top-left.ts';
import { topRight } from './top-right.ts';

export const cameraTemplates: readonly CameraTemplate[] = [
  topLeft,
  topRight,
  bottomLeft,
  bottomRight,
  orbit,
  straightOn,
];

export function findTemplate(id: string): CameraTemplate | undefined {
  return cameraTemplates.find((template) => template.id === id);
}
