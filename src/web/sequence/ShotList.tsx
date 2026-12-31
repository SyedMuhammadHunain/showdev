import { useRef } from 'react';
import { findTemplate } from '../../shared/templates/index.ts';
import { totalSeconds } from '../../shared/timeline/index.ts';
import type { Zoom } from '../../shared/types.ts';
import { useShowcase } from '../store.ts';

const zoomLabels: Record<Zoom, string> = { in: 'Zoom in', out: 'Zoom out', none: 'No zoom' };

export function ShotList() {
  const shots = useShowcase((state) => state.shots);
  const page = useShowcase((state) => state.page);
  const activeShotId = useShowcase((state) => state.activeShotId);
  const isPlaying = useShowcase((state) => state.isPlaying);
  const hasHandle = useShowcase((state) => state.handle !== null);
  const isLocked = useShowcase((state) => state.exportState.status === 'running');
  const { play, pause, removeShot, setZoom } = useShowcase.getState();
  const headingRef = useRef<HTMLHeadingElement>(null);

  function remove(shotId: string): void {
    removeShot(shotId);
    // The focused button disappears with its row, which would drop keyboard users to the top.
    headingRef.current?.focus();
  }

  return (
    <section className="sequence" aria-labelledby="sequence-heading">
      <div className="sequence-bar">
        <button
          type="button"
          className="button play-button"
          onClick={isPlaying ? pause : play}
          disabled={isLocked || !hasHandle || shots.length === 0}
        >
          {isPlaying ? 'Pause' : 'Play'}
        </button>
        <h2 id="sequence-heading" ref={headingRef} tabIndex={-1}>
          Shots
        </h2>
        <p className="muted total">Total {page ? Number(totalSeconds(shots, page).toFixed(1)) : 0}s</p>
      </div>

      {shots.length === 0 ? (
        <p className="muted empty">No shots yet. Pick a camera template to add one.</p>
      ) : (
        <ol className="shots">
          {shots.map((shot, index) => {
            const template = findTemplate(shot.templateId);
            const name = template?.name ?? shot.templateId;
            const isActive = shot.id === activeShotId;
            return (
              <li
                key={shot.id}
                className={isActive ? 'shot is-active' : 'shot'}
                aria-current={isActive ? 'true' : undefined}
              >
                <span className="shot-number">{index + 1}</span>
                <span className="shot-name">{name}</span>
                <span className="muted">{template?.durationSeconds}s</span>
                <select
                  value={shot.zoom}
                  onChange={(event) => setZoom(shot.id, event.target.value as Zoom)}
                  disabled={isLocked}
                  aria-label={`Zoom for shot ${index + 1}, ${name}`}
                >
                  {Object.entries(zoomLabels).map(([zoom, label]) => (
                    <option key={zoom} value={zoom}>
                      {label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="button quiet"
                  onClick={() => remove(shot.id)}
                  disabled={isLocked}
                  aria-label={`Remove shot ${index + 1}, ${name}`}
                >
                  Remove
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
