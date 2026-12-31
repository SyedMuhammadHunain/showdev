import { useEffect } from 'react';
import { VIDEO_FPS } from '../../shared/config.ts';
import { shotIndexAt, totalSeconds } from '../../shared/timeline/index.ts';
import { playhead, useShowcase } from '../store.ts';

/** Draws the preview canvas: a still frame while paused, the running sequence while playing. */
export function usePreview(): void {
  const handle = useShowcase((state) => state.handle);
  const shots = useShowcase((state) => state.shots);
  const page = useShowcase((state) => state.page);
  const isPlaying = useShowcase((state) => state.isPlaying);
  const previewSeconds = useShowcase((state) => state.previewSeconds);
  // The export loop draws on the same canvas, so the preview must stay off it.
  const isExporting = useShowcase((state) => state.exportState.status === 'running');

  useEffect(() => {
    if (!handle || isPlaying || isExporting) return;
    handle.renderAt(previewSeconds);
  }, [handle, shots, isPlaying, previewSeconds, isExporting]);

  useEffect(() => {
    if (!handle || !page || !isPlaying) return;
    const endSeconds = totalSeconds(shots, page);
    // The end time itself is past the last shot; stop on the last video frame instead.
    const lastFrameSeconds = Math.max(0, endSeconds - 1 / VIDEO_FPS);
    const startMs = performance.now() - playhead.seconds * 1000;
    let frame = requestAnimationFrame(draw);

    const sequencePage = page;
    function draw(): void {
      const elapsedSeconds = (performance.now() - startMs) / 1000;
      const seconds = Math.min(elapsedSeconds, lastFrameSeconds);
      playhead.seconds = seconds;
      handle?.renderAt(seconds);

      const { activeShotId, setActiveShot, finishPlayback } = useShowcase.getState();
      if (elapsedSeconds >= endSeconds) {
        finishPlayback(lastFrameSeconds);
        return;
      }
      const shotId = shots[shotIndexAt(shots, sequencePage, seconds)]?.id ?? null;
      if (shotId !== activeShotId) setActiveShot(shotId);
      frame = requestAnimationFrame(draw);
    }

    return () => cancelAnimationFrame(frame);
  }, [handle, shots, page, isPlaying]);
}
