import { useMemo } from 'react';
import { videoCards } from '../shared/cards.ts';
import { MAX_PAGE_HEIGHT_CSS_PX } from '../shared/config.ts';
import { pageNames } from '../shared/pages.ts';
import type { CapturedPage } from '../shared/types.ts';
import { BackgroundPicker } from './panel/BackgroundPicker.tsx';
import { CardEditor } from './panel/CardEditor.tsx';
import { LinkForm } from './panel/LinkForm.tsx';
import { PageList } from './panel/PageList.tsx';
import { TemplatePicker } from './panel/TemplatePicker.tsx';
import { ShowcaseCanvas } from './scene/ShowcaseCanvas.tsx';
import { ExportControls } from './sequence/ExportControls.tsx';
import { ShotList } from './sequence/ShotList.tsx';
import { usePreview } from './sequence/use-preview.ts';
import { useShowcase } from './store.ts';

export function App() {
  const pages = useShowcase((state) => state.pages);
  const shots = useShowcase((state) => state.shots);
  const background = useShowcase((state) => state.background);
  const drafts = useShowcase((state) => state.cards);
  const cards = useMemo(() => videoCards(drafts, pages[0]), [drafts, pages]);
  const isChoosing = useShowcase((state) => state.found !== null);
  const failedPages = useShowcase((state) => state.failedPages);
  const sceneError = useShowcase((state) => state.sceneError);
  // Store actions keep one identity, so the canvas does not see new callbacks on each render.
  const { applyPickedBackground, setHandle, setSceneError } = useShowcase.getState();
  usePreview();

  const [page] = pages;
  if (!page) {
    return (
      <main className="start">
        <h1>demo-cr</h1>
        <p className="muted">Paste a website link to make a 3D showcase video.</p>
        <LinkForm />
      </main>
    );
  }

  const names = pageNames(pages);
  /** The names of the pages a notice is about. */
  const named = (isAffected: (captured: CapturedPage) => boolean) =>
    names.filter((_, i) => isAffected(pages[i]!)).join(', ');
  const truncated = named((captured) => captured.isTruncated);
  const stillAnimations = named((captured) => captured.skippedRegionCount > 0);

  return (
    <div className="editor">
      <main className="workspace">
        <header>
          <h1>demo-cr</h1>
          <p className="muted page-title">
            {pages.length > 1 ? `${pages.length} pages` : page.title || page.sourceUrl}
          </p>
        </header>
        {failedPages.map((failure) => (
          <p key={failure} className="error" role="status">
            Could not capture {failure}
          </p>
        ))}
        {truncated && (
          <p className="muted" role="status">
            {truncated} is very long, so only about the first{' '}
            {MAX_PAGE_HEIGHT_CSS_PX.toLocaleString('en-US')} pixels were captured.
          </p>
        )}
        {stillAnimations && (
          <p className="muted" role="status">
            Some animations on {stillAnimations} could not be recorded, so they stay still in the
            video.
          </p>
        )}
        <section className="stage" aria-label="Preview">
          <ShowcaseCanvas
            pages={pages}
            shots={shots}
            background={background}
            cards={cards}
            onBackgroundPicked={applyPickedBackground}
            onReady={setHandle}
            onError={setSceneError}
          />
        </section>
        {sceneError && (
          <p className="error" role="alert">
            Preview problem: {sceneError}
          </p>
        )}
        <ShotList />
        <ExportControls />
      </main>
      <aside className="panel" aria-label="Page and templates">
        <LinkForm />
        {!isChoosing && <PageList />}
        <BackgroundPicker />
        <CardEditor />
        <TemplatePicker />
      </aside>
    </div>
  );
}
