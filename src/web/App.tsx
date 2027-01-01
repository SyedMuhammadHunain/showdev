import { MAX_PAGE_HEIGHT_CSS_PX } from '../shared/config.ts';
import { BackgroundPicker } from './panel/BackgroundPicker.tsx';
import { LinkForm } from './panel/LinkForm.tsx';
import { TemplatePicker } from './panel/TemplatePicker.tsx';
import { ShowcaseCanvas } from './scene/ShowcaseCanvas.tsx';
import { ExportControls } from './sequence/ExportControls.tsx';
import { ShotList } from './sequence/ShotList.tsx';
import { usePreview } from './sequence/use-preview.ts';
import { useShowcase } from './store.ts';

export function App() {
  const pages = useShowcase((state) => state.pages);
  const page = pages[0];
  const shots = useShowcase((state) => state.shots);
  const background = useShowcase((state) => state.background);
  const sceneError = useShowcase((state) => state.sceneError);
  // Store actions keep one identity, so the canvas does not see new callbacks on each render.
  const { setBackground, setHandle, setSceneError } = useShowcase.getState();
  usePreview();

  if (!page) {
    return (
      <main className="start">
        <h1>demo-cr</h1>
        <p className="muted">Paste a website link to make a 3D showcase video.</p>
        <LinkForm />
      </main>
    );
  }

  return (
    <div className="editor">
      <main className="workspace">
        <header>
          <h1>demo-cr</h1>
          <p className="muted page-title">{page.title || page.sourceUrl}</p>
        </header>
        {page.isTruncated && (
          <p className="muted" role="status">
            This page is very long, so only about the first{' '}
            {MAX_PAGE_HEIGHT_CSS_PX.toLocaleString('en-US')} pixels were captured.
          </p>
        )}
        {page.skippedRegionCount > 0 && (
          <p className="muted" role="status">
            Some animations could not be recorded, so they stay still in the video.
          </p>
        )}
        <section className="stage" aria-label="Preview">
          <ShowcaseCanvas
            pages={pages}
            shots={shots}
            background={background}
            onBackgroundPicked={setBackground}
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
        <BackgroundPicker />
        <TemplatePicker />
      </aside>
    </div>
  );
}
