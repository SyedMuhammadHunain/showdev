import { useMemo, useRef, type CSSProperties } from 'react';
import { pageNames } from '../../shared/pages.ts';
import { findTemplate } from '../../shared/templates/index.ts';
import { shotSpans } from '../../shared/timeline/index.ts';
import { useShowcase } from '../store.ts';
import { Playhead } from './Playhead.tsx';
import { timelineLayout } from './timeline-layout.ts';

const seconds = (value: number) => `${Number(value.toFixed(1))}s`;

/** The video from end to end: each shot as wide as its share of it. */
export function Timeline() {
  const shots = useShowcase((state) => state.shots);
  const pages = useShowcase((state) => state.pages);
  const activeShotId = useShowcase((state) => state.activeShotId);
  const isPlaying = useShowcase((state) => state.isPlaying);
  const hasHandle = useShowcase((state) => state.handle !== null);
  const isLocked = useShowcase((state) => state.exportState.status === 'running');
  const { play, pause, removeShot, setShotPage } = useShowcase.getState();
  const names = pageNames(pages);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const spans = useMemo(() => shotSpans(shots, pages), [shots, pages]);
  const { blocks, minWidthRem } = timelineLayout(spans);
  const total = spans.at(-1)?.endSeconds ?? 0;

  function remove(shotId: string): void {
    removeShot(shotId);
    // The focused button disappears with its block, which would drop keyboard users to the top.
    headingRef.current?.focus();
  }

  return (
    <section className="sequence" aria-labelledby="sequence-heading">
      <div className="transport">
        <button
          type="button"
          className="button play-button"
          onClick={isPlaying ? pause : play}
          disabled={isLocked || !hasHandle || shots.length === 0}
        >
          {isPlaying ? 'Pause' : 'Play'}
        </button>
        <h2 id="sequence-heading" ref={headingRef} tabIndex={-1}>
          Timeline
        </h2>
        <p className="muted num total">Total {seconds(total)}</p>
      </div>

      <div className="timeline" ref={scrollRef}>
        {shots.length === 0 ? (
          <p className="muted empty">No shots yet. Pick a camera template to add one.</p>
        ) : (
          <div className="track" style={{ minWidth: `${minWidthRem}rem` }}>
            <ol className="shots">
              {shots.map((shot, index) => {
                const name = findTemplate(shot.templateId)?.name ?? shot.templateId;
                const span = spans[index]!;
                const block = blocks[index]!;
                const length = span.endSeconds - span.startSeconds;
                const isActive = shot.id === activeShotId;
                const place = {
                  left: `${block.leftPercent}%`,
                  width: `${block.widthPercent}%`,
                  // Keeps the block's own text clear of the parts it shares with its neighbours.
                  '--in': `${block.inPercent}%`,
                  '--out': `${block.outPercent}%`,
                } as CSSProperties;
                return (
                  <li
                    key={shot.id}
                    className={isActive ? 'shot is-active' : 'shot'}
                    aria-current={isActive ? 'true' : undefined}
                    style={place}
                  >
                    {span.dissolveSeconds > 0 && (
                      <span
                        className="dissolve"
                        style={{ width: `${(span.dissolveSeconds / length) * 100}%` }}
                        aria-hidden="true"
                      />
                    )}
                    <p className="shot-head">
                      <span className="shot-number">{index + 1}</span>
                      <span className="shot-name" title={name}>
                        {name}
                      </span>
                    </p>
                    <div className="shot-row">
                      <p className="muted num">
                        {seconds(length - span.moveSeconds)}
                        {span.moveSeconds > 0 && ` + ${seconds(span.moveSeconds)} move`}
                        {span.dissolveSeconds > 0 && (
                          <span className="visually-hidden">
                            , dissolves in over {seconds(span.dissolveSeconds)}
                          </span>
                        )}
                      </p>
                      <button
                        type="button"
                        className="button quiet"
                        onClick={() => remove(shot.id)}
                        disabled={isLocked}
                        aria-label={`Remove shot ${index + 1}, ${name}`}
                      >
                        Remove
                      </button>
                    </div>
                    {pages.length > 1 && (
                      <select
                        value={shot.pageId}
                        onChange={(event) => setShotPage(shot.id, event.target.value)}
                        disabled={isLocked}
                        aria-label={`Page for shot ${index + 1}, ${name}`}
                      >
                        {pages.map((page, i) => (
                          <option key={page.id} value={page.id}>
                            {names[i]}
                          </option>
                        ))}
                      </select>
                    )}
                  </li>
                );
              })}
            </ol>
            <Playhead totalSeconds={total} scrollRef={scrollRef} />
          </div>
        )}
      </div>
    </section>
  );
}
