import { useState, type FormEvent } from 'react';
import { MAX_PAGES, pageNames } from '../../shared/pages.ts';
import { useShowcase } from '../store.ts';

export function PageList() {
  const [link, setLink] = useState('');
  const pages = useShowcase((state) => state.pages);
  const isCapturing = useShowcase((state) => state.isCapturing);
  const isAdding = useShowcase((state) => state.isAddingPage);
  const error = useShowcase((state) => state.addError);
  const step = useShowcase((state) => state.captureStep);
  const isLocked = useShowcase((state) => state.exportState.status === 'running');
  const { addPage, removePage } = useShowcase.getState();
  const names = pageNames(pages);
  const isFull = pages.length >= MAX_PAGES;

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (!link.trim()) return;
    await addPage(link);
    // Kept after a failure, so that a typing mistake can be fixed.
    if (!useShowcase.getState().addError) setLink('');
  }

  return (
    <section aria-labelledby="pages-heading">
      <h2 id="pages-heading">Pages</h2>
      <ol className="pages">
        {pages.map((page, i) => (
          <li key={page.id}>
            <span className="page-name" title={page.sourceUrl}>
              {names[i]}
            </span>
            {pages.length > 1 && (
              <button
                type="button"
                className="button quiet"
                onClick={() => removePage(page.id)}
                disabled={isLocked}
                aria-label={`Remove page ${names[i]}`}
              >
                Remove
              </button>
            )}
          </li>
        ))}
      </ol>
      <form className="link-form" onSubmit={(event) => void submit(event)} aria-busy={isAdding}>
        <label htmlFor="add-page">Add page</label>
        <div className="link-row">
          <input
            id="add-page"
            type="text"
            spellCheck={false}
            placeholder="/pricing or https://…"
            value={link}
            onChange={(event) => setLink(event.target.value)}
            readOnly={isAdding}
            disabled={isLocked || isFull}
            aria-invalid={error !== null}
            aria-describedby="add-page-status"
          />
          <button
            type="submit"
            className="button"
            disabled={isCapturing || isLocked || isFull || link.trim() === ''}
          >
            Add page
          </button>
        </div>
        <p id="add-page-status" className={error ? 'error' : 'muted'} role="status">
          {isAdding ? 'Capturing the page.' : error}
          {isFull && `${MAX_PAGES} pages is the most for one video.`}
        </p>
        {isAdding && step && <p className="muted">{step}</p>}
      </form>
    </section>
  );
}
