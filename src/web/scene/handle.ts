/**
 * What preview and export both use to draw. The canvas buffer is always
 * VIDEO_WIDTH_PX x VIDEO_HEIGHT_PX; CSS scales it down on screen.
 */
export interface ShowcaseHandle {
  canvas: HTMLCanvasElement;
  /** Loads everything the frame at `seconds` needs at full quality. Export awaits it. */
  prepare(seconds: number): Promise<void>;
  /**
   * Synchronously draws the sequence at `seconds` with whatever has loaded. After `prepare` for
   * the same time, the same input always gives the same picture.
   */
  renderAt(seconds: number): void;
}
