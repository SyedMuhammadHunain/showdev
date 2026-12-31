import { useShowcase } from '../store.ts';

export function ExportControls() {
  const exportState = useShowcase((state) => state.exportState);
  const canExport = useShowcase(
    (state) => state.shots.length > 0 && state.handle !== null && !state.isCapturing,
  );
  const { startExport } = useShowcase.getState();
  const isRunning = exportState.status === 'running';

  return (
    <section className="export" aria-label="Export">
      <button
        type="button"
        className="button primary"
        onClick={() => void startExport()}
        disabled={!canExport || isRunning}
      >
        Export MP4
      </button>

      {isRunning && (
        <div className="export-progress">
          <progress max={100} value={exportState.percent} aria-label="Export progress" />
          <span className="percent">{exportState.percent}%</span>
        </div>
      )}

      {/* The percentage stays outside the live region so it is not read out on every step. */}
      <p className="export-status" role="status">
        {isRunning && 'Exporting. Keep this tab open until it is done.'}
        {exportState.status === 'done' && (
          <>
            Video is ready.{' '}
            <a href={exportState.downloadUrl} download>
              Download MP4
            </a>
          </>
        )}
        {exportState.status === 'failed' && (
          <span className="error">Export failed. {exportState.message}</span>
        )}
      </p>
    </section>
  );
}
