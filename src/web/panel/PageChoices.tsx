import { useRef, useState, type FormEvent } from 'react';
import { MAX_PAGES } from '../../shared/pages.ts';
import { useShowcase, type FoundPages } from '../store.ts';

interface PageChoicesProps {
  found: FoundPages;
  /** Puts the focus somewhere that stays when the list goes. */
  onClose: () => void;
}

/** The pages found on the website, for the user to tick before they are captured. */
export function PageChoices({ found, onClose }: PageChoicesProps) {
  const [link, setLink] = useState('');
  const isCapturing = useShowcase((state) => state.isCapturing);
  const isLocked = useShowcase(
    (state) => state.isCapturing || state.exportState.status === 'running',
  );
  const { toggleChoice, addChoice, cancelChoice, captureChosen } = useShowcase.getState();
  const count = found.choices.filter((choice) => choice.isTicked).length;
  const addRef = useRef<HTMLInputElement>(null);

  function submit(event: FormEvent): void {
    event.preventDefault();
    addChoice(link);
    setLink('');
    // The emptied field disables its button, which may have had the focus.
    addRef.current?.focus();
  }

  return (
    <div className="page-choices">
      <fieldset disabled={isLocked}>
        <legend>Pages to capture</legend>
        <ul>
          {found.choices.map(({ url, name, isTicked }) => (
            <li key={url}>
              <label>
                <input
                  type="checkbox"
                  checked={isTicked}
                  onChange={() => toggleChoice(url)}
                  disabled={!isTicked && count >= MAX_PAGES}
                />
                <span className="page-name">{name}</span>
                <span className="muted page-name">{pathOf(url, found.siteUrl)}</span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
      <p className="muted">Up to {MAX_PAGES} pages.</p>
      <form className="link-form" onSubmit={submit}>
        <label htmlFor="add-choice">Add page</label>
        <div className="link-row">
          <input
            ref={addRef}
            id="add-choice"
            type="text"
            spellCheck={false}
            placeholder="/pricing or https://…"
            value={link}
            onChange={(event) => setLink(event.target.value)}
            disabled={isLocked}
          />
          <button type="submit" className="button" disabled={isLocked || link.trim() === ''}>
            Add page
          </button>
        </div>
      </form>
      <div className="choice-actions">
        <button
          type="button"
          className="button primary"
          onClick={() => {
            onClose();
            void captureChosen();
          }}
          disabled={isLocked || count === 0}
        >
          {isCapturing ? 'Capturing...' : `Capture ${count} ${count === 1 ? 'page' : 'pages'}`}
        </button>
        <button
          type="button"
          className="button quiet"
          onClick={() => {
            onClose();
            cancelChoice();
          }}
          disabled={isLocked}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

/** Short form of a link: only the path for a page of the entered website. */
function pathOf(url: string, siteUrl: string): string {
  const page = URL.parse(url);
  return page && page.origin === URL.parse(siteUrl)?.origin ? page.pathname : url;
}
