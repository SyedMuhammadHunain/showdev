import { Notices } from './Notices.tsx';
import { LinkForm } from './panel/LinkForm.tsx';
import { Panel } from './panel/Panel.tsx';
import { ShowcaseCanvas } from './scene/ShowcaseCanvas.tsx';
import { Timeline } from './sequence/Timeline.tsx';
import { usePreview } from './sequence/use-preview.ts';
import { useShowcase } from './store.ts';

export function App() {
  const pages = useShowcase((state) => state.pages);
  const shots = useShowcase((state) => state.shots);
  const background = useShowcase((state) => state.background);
  // Store actions keep one identity, so the canvas does not see new callbacks on each render.
  const { applyPickedBackground, setHandle, setSceneError } = useShowcase.getState();
  usePreview();

  const [page] = pages;
  if (!page) {
    return (
      <main className="start">
        {/* The shape of the video to come. */}
        <div className="start-frame">
          <h1>demo-cr</h1>
          <p className="lead">Paste a website link to make a 3D showcase video.</p>
          <LinkForm />
        </div>
      </main>
    );
  }

  return (
    <div className="editor">
      <main className="workspace">
        <header className="masthead">
          <h1>demo-cr</h1>
          <p className="muted page-title">
            {pages.length > 1 ? `${pages.length} pages` : page.title || page.sourceUrl}
          </p>
        </header>
        <Notices />
        <div className="stage-area">
          <section className="stage" aria-label="Preview">
            <ShowcaseCanvas
              pages={pages}
              shots={shots}
              background={background}
              onBackgroundPicked={applyPickedBackground}
              onReady={setHandle}
              onError={setSceneError}
            />
          </section>
        </div>
        <Timeline />
      </main>
      <Panel />
    </div>
  );
}
