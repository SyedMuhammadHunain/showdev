import { useEffect, useRef, type RefObject } from 'react';
import { playhead, useShowcase } from '../store.ts';
import { playheadPercent } from './timeline-layout.ts';

interface PlayheadProps {
  totalSeconds: number;
  scrollRef: RefObject<HTMLDivElement | null>;
}

/** The line at the playing position. Moved directly, as React is not told of every frame. */
export function Playhead({ totalSeconds, scrollRef }: PlayheadProps) {
  const lineRef = useRef<HTMLDivElement>(null);
  const isPlaying = useShowcase((state) => state.isPlaying);
  const previewSeconds = useShowcase((state) => state.previewSeconds);

  useEffect(() => {
    const line = lineRef.current!;
    const scroller = scrollRef.current!;
    function place(seconds: number): void {
      const percent = playheadPercent(seconds, totalSeconds);
      // As wide as the track, so a percentage of itself is the same share of the track.
      line.style.transform = `translateX(${percent}%)`;
      const x = (percent / 100) * line.offsetWidth;
      const isOutOfView = x < scroller.scrollLeft || x > scroller.scrollLeft + scroller.clientWidth;
      if (isOutOfView) scroller.scrollLeft = x - scroller.clientWidth / 4;
    }

    if (!isPlaying) {
      place(previewSeconds);
      return;
    }
    let frame = requestAnimationFrame(function follow() {
      place(playhead.seconds);
      frame = requestAnimationFrame(follow);
    });
    return () => cancelAnimationFrame(frame);
  }, [isPlaying, previewSeconds, totalSeconds, scrollRef]);

  return <div ref={lineRef} className="playhead" aria-hidden="true" />;
}
