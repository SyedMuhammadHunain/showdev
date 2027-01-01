import { useRef, useState, type FormEvent } from 'react';
import { useShowcase } from '../store.ts';
import { captureText } from './capture-text.ts';
import { PageChoices } from './PageChoices.tsx';
import { Progress } from './Progress.tsx';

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
  const inputRef = useRef<HTMLInputElement>(null);
  const isStart = useShowcase((state) => state.pages.length === 0);
  // While its group is closed, the group's status line says this instead.
  const isOutOfView = useShowcase(
    (state) => state.pages.length > 0 && state.openGroup !== 'pages',
  );

  function submit(event: FormEvent): void {
    event.preventDefault();
    const link = url.trim();
    if (!link) return;
    // The button is disabled while capturing, which would drop the focus.
    inputRef.current?.focus();
    void capture(link);
  }

  return (
    <>
      <form className="link-form" onSubmit={submit} aria-busy={isCapturing}>
        <label htmlFor="link">Website link</label>
        <div className="link-row">
          {/* Not type="url": the server's message shows inline, unlike the browser's popup. */}
          <input
            ref={inputRef}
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
            // One primary action at a time: in the editor, and among page choices, it is another.
            className={isStart && !found ? 'button primary' : 'button'}
            disabled={isBusy || isLocked || url.trim() === ''}
          >
            {isCapturing ? 'Capturing...' : 'Capture'}
          </button>
        </div>
        <p id="link-status" className={error ? 'error' : 'muted'} role="status">
          {!isOutOfView && (isCapturing ? captureText(false, position) : error)}
        </p>
        {/* Outside the live region, so the changing percentage is not read out. */}
        {!isOutOfView && isCapturing && (
          <>
            {step && <p className="muted">{step}</p>}
            <Progress />
          </>
        )}
      </form>
      {found && <PageChoices found={found} onClose={() => inputRef.current?.focus()} />}
    </>
  );
}
