import { useRef } from 'react';
import { videoCards } from '../../shared/cards.ts';
import { pageNames } from '../../shared/pages.ts';
import { findTemplate } from '../../shared/templates/index.ts';
import { videoSeconds } from '../../shared/timeline/cards.ts';
import { totalSeconds } from '../../shared/timeline/index.ts';
import { useShowcase } from '../store.ts';

export function ShotList() {
  const shots = useShowcase((state) => state.shots);
  const pages = useShowcase((state) => state.pages);
  const activeShotId = useShowcase((state) => state.activeShotId);
  const isPlaying = useShowcase((state) => state.isPlaying);
  const hasHandle = useShowcase((state) => state.handle !== null);
  const isLocked = useShowcase((state) => state.exportState.status === 'running');
  const drafts = useShowcase((state) => state.cards);
  // Without shots there is no video, whatever the cards say.
  const total =
    shots.length > 0 ? videoSeconds(totalSeconds(shots, pages), videoCards(drafts, pages[0])) : 0;
  const { play, pause, removeShot, setShotPage } = useShowcase.getState();
  const names = pageNames(pages);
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
        <p className="muted total">Total {Number(total.toFixed(1))}s</p>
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
