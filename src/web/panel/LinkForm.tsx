import { useState, type FormEvent } from 'react';
import { useShowcase } from '../store.ts';
import { PageChoices } from './PageChoices.tsx';

export function LinkForm() {
  const [url, setUrl] = useState(() => useShowcase.getState().siteUrl);
  const isBusy = useShowcase((state) => state.isCapturing);
  // A page being added reports next to its own field.
  const isCapturing = useShowcase((state) => state.isCapturing && !state.isAddingPage);
  const error = useShowcase((state) => state.captureError);
  const step = useShowcase((state) => state.captureStep);
  const isLocked = useShowcase((state) => state.exportState.status === 'running');
  const position = useShowcase((state) => state.capturePosition);
  const found = useShowcase((state) => state.found);
  const { capture } = useShowcase.getState();

  function submit(event: FormEvent): void {
    event.preventDefault();
    const link = url.trim();
    if (link) void capture(link);
  }

  return (
    <>
      <form className="link-form" onSubmit={submit} aria-busy={isCapturing}>
        <label htmlFor="link">Website link</label>
        <div className="link-row">
          {/* Not type="url": the server's message shows inline, unlike the browser's popup. */}
          <input
            id="link"
            type="text"
            inputMode="url"
            autoComplete="url"
            spellCheck={false}
            placeholder="https://example.com"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            readOnly={isCapturing}
            disabled={isLocked}
            aria-invalid={error !== null}
            aria-describedby="link-status"
          />
          <button
            type="submit"
            className="button primary"
            disabled={isBusy || isLocked || url.trim() === ''}
          >
            {isCapturing ? 'Capturing...' : 'Capture'}
          </button>
        </div>
        <p id="link-status" className={error ? 'error' : 'muted'} role="status">
          {isCapturing
            ? position || 'Capturing. Pages with animations can take a few minutes.'
            : error}
        </p>
        {/* Outside the live region, so the changing percentage is not read out. */}
        {isCapturing && step && <p className="muted">{step}</p>}
      </form>
      {found && <PageChoices found={found} />}
    </>
  );
}
