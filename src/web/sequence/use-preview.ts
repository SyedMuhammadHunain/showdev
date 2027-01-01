import { useEffect, useMemo } from 'react';
import { videoCards } from '../../shared/cards.ts';
import { VIDEO_FPS } from '../../shared/config.ts';
import { cardAt, sequenceSecondsAt, videoSeconds } from '../../shared/timeline/cards.ts';
import { shotIndexAt, totalSeconds } from '../../shared/timeline/index.ts';
import { playhead, useShowcase } from '../store.ts';

/** Draws the preview canvas: a still frame while paused, the running sequence while playing. */
export function usePreview(): void {
  const handle = useShowcase((state) => state.handle);
  const shots = useShowcase((state) => state.shots);
  const pages = useShowcase((state) => state.pages);
  const drafts = useShowcase((state) => state.cards);
  const cards = useMemo(() => videoCards(drafts, pages[0]), [drafts, pages]);
  const isPlaying = useShowcase((state) => state.isPlaying);
  const previewSeconds = useShowcase((state) => state.previewSeconds);
  // The export loop draws on the same canvas, so the preview must stay off it.
  const isExporting = useShowcase((state) => state.exportState.status === 'running');

  useEffect(() => {
    if (!handle || isPlaying || isExporting) return;
    handle.renderAt(previewSeconds);
  }, [handle, shots, cards, isPlaying, previewSeconds, isExporting]);

  useEffect(() => {
    if (!handle || !isPlaying) return;
    const shotsSeconds = totalSeconds(shots, pages);
    const endSeconds = videoSeconds(shotsSeconds, cards);
    // The end time itself is past the last shot; stop on the last video frame instead.
    const lastFrameSeconds = Math.max(0, endSeconds - 1 / VIDEO_FPS);
    const startMs = performance.now() - playhead.seconds * 1000;
    let frame = requestAnimationFrame(draw);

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
      // No shot is on screen while a card covers it.
      const isCovered = cardAt(seconds, shotsSeconds, cards)?.opacity === 1;
      const sequenceSeconds = sequenceSecondsAt(seconds, shotsSeconds, cards);
      const shotId = isCovered ? null : (shots[shotIndexAt(shots, pages, sequenceSeconds)]?.id ?? null);
      if (shotId !== activeShotId) setActiveShot(shotId);
      frame = requestAnimationFrame(draw);
    }

    return () => cancelAnimationFrame(frame);
  }, [handle, shots, pages, cards, isPlaying]);
}
