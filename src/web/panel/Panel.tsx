import { useEffect } from 'react';
import { useShowcase } from '../store.ts';
import { ExportButton, ExportStatus } from '../sequence/ExportControls.tsx';
import { BackgroundPicker } from './BackgroundPicker.tsx';
import { focusGroup, Group } from './Group.tsx';
import { LinkForm } from './LinkForm.tsx';
import { PageList } from './PageList.tsx';
import { PagesStatus } from './PagesStatus.tsx';
import { exportSummary, lookSummary, pagesSummary, shotsSummary } from './summaries.ts';
import { TemplatePicker } from './TemplatePicker.tsx';

export function Panel() {
  const pages = useShowcase((state) => state.pages);
  const shots = useShowcase((state) => state.shots.length);
  const isChoosing = useShowcase((state) => state.found !== null);
  const pagesText = useShowcase((state) =>
    pagesSummary({ ...state, pages: state.pages.length, isChoosing: state.found !== null }),
  );
  const lookText = useShowcase(lookSummary);
  const isReady = useShowcase((state) => state.handle !== null && !state.isCapturing);
  const exportState = useShowcase((state) => state.exportState);
  const exportText = exportSummary({ shots, isReady, exportState });
  const firstPageId = pages[0]?.id;

  // A capture takes away the form or button that had the focus.
  useEffect(() => {
    const focused = document.activeElement;
    if (!focused || focused === document.body || focused.closest('[hidden]')) focusGroup('shots');
  }, [firstPageId]);

  return (
    <aside className="panel" aria-label="Video settings">
      <Group id="pages" title="Pages" summary={pagesText} status={<PagesStatus />}>
        <LinkForm />
        {!isChoosing && <PageList />}
      </Group>
      <Group id="shots" title="Shots" summary={shotsSummary(shots)}>
        <TemplatePicker />
      </Group>
      <Group id="look" title="Look" summary={lookText}>
        <BackgroundPicker />
      </Group>
      <Group
        id="export"
        title="Export"
        summary={exportText}
        // Not while choosing pages, when capturing them is the next step.
        isNext={exportText === 'Ready' && !isChoosing}
        status={<ExportStatus />}
      >
        <ExportButton />
      </Group>
    </aside>
  );
}
