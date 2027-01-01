/** One horizontal slice of a full-page screenshot, in image pixels. */
export interface CapturedTile {
  url: string;
  topPx: number;
  widthPx: number;
  heightPx: number;
}

/** A part of the page that moves by itself, recorded as LOOP_FRAMES images. In image pixels. */
export interface MovingRegion {
  /** Frame n is served at /api/captures/<page id>/<name>/<n>.jpg. */
  name: string;
  leftPx: number;
  topPx: number;
  widthPx: number;
  heightPx: number;
}

export interface CaptureProgress {
  message: string;
}

/** Full-page screenshot. Tiles are ordered top to bottom and cover the page exactly. */
export interface CapturedPage {
  id: string;
  sourceUrl: string;
  title: string;
  widthPx: number;
  heightPx: number;
  /** True when the page went on past the captured part. */
  isTruncated: boolean;
  regions: MovingRegion[];
  /** Moving areas that were found but stay still in the video. */
  skippedRegionCount: number;
  tiles: CapturedTile[];
}

export type EasingName = 'linear' | 'easeInOut';

/**
 * Camera pose relative to the page, so one template fits pages of any height.
 * All lengths are in page widths. With yaw and pitch at 0 the camera faces the page squarely.
 */
export interface CameraPose {
  /** Positive moves the camera to the viewer's right of the page. */
  yawDegrees: number;
  /** Positive moves the camera above the focus point, looking down. */
  pitchDegrees: number;
  rollDegrees: number;
  /** Focus point, from the page centre. Positive is right. */
  focusX: number;
  /** Focus point as a fraction of page height: 0 is the top, 1 is the bottom. */
  anchorY: number;
  /** Offset from anchorY in page widths. Positive is down the page. The result is clamped to the page. */
  offsetY: number;
}

export interface CameraTemplate {
  id: string;
  name: string;
  description: string;
  durationSeconds: number;
  easing: EasingName;
  from: CameraPose;
  to: CameraPose;
}

export interface Shot {
  id: string;
  templateId: string;
  /** The captured page this shot films. */
  pageId: string;
}

/** A page of a website that can be captured. */
export interface PageChoice {
  url: string;
  name: string;
}

export interface FindPagesResponse {
  /** The entered page first. */
  pages: PageChoice[];
}

/** Body of every non-2xx API response. */
export interface ApiErrorBody {
  error: { code: string; message: string };
}

export interface StartExportRequest {
  widthPx: number;
  heightPx: number;
  fps: number;
  frameCount: number;
}

export interface StartExportResponse {
  id: string;
}

export interface FinishExportResponse {
  downloadUrl: string;
}
