import { useEffect, useRef } from 'react';
import { focusGroup } from '../panel/Group.tsx';
import { useShowcase } from '../store.ts';

export function ExportButton() {
  const status = useShowcase((state) => state.exportState.status);
  const canExport = useShowcase(
    (state) => state.shots.length > 0 && state.handle !== null && !state.isCapturing,
  );
  const { startExport } = useShowcase.getState();

  function start(): void {
    // The button is disabled while the export runs, which would drop the focus.
    focusGroup('export');
    void startExport();
  }

  return (
    <button
      type="button"
      // Once there is a video, downloading it is the next step.
      className={status === 'done' ? 'button' : 'button primary'}
      onClick={start}
      disabled={!canExport || status === 'running'}
    >
      Export MP4
    </button>
  );
}

/** Progress and the finished video, in view even when the Export group is closed. */
export function ExportStatus() {
  const exportState = useShowcase((state) => state.exportState);
  const linkRef = useRef<HTMLAnchorElement>(null);
  const isRunning = exportState.status === 'running';

  useEffect(() => {
    if (exportState.status !== 'done') return;
    const focused = document.activeElement;
    // Only for someone still waiting at Export; anyone who moved on keeps their place.
    if (!focused || focused === document.body || focused.id === 'group-export-button') {
      linkRef.current?.focus();
    }
  }, [exportState.status]);

  return (
    <div className="group-status">
      {isRunning && (
        <div className="export-progress">
          <progress max={100} value={exportState.percent} aria-label="Export progress" />
          <span className="num">{exportState.percent}%</span>
        </div>
      )}
      {/* The percentage stays outside the live region so it is not read out on every step. */}
      <p role="status">
        {isRunning && 'Exporting. Keep this tab open until it is done.'}
        {exportState.status === 'done' && 'Video is ready.'}
        {exportState.status === 'failed' && (
          <span className="error">Export failed. {exportState.message}</span>
        )}
      </p>
      {exportState.status === 'done' && (
        <a ref={linkRef} className="button primary download" href={exportState.downloadUrl} download>
          Download MP4
        </a>
      )}
    </div>
  );
}
