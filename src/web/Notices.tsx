import { MAX_PAGE_HEIGHT_CSS_PX } from '../shared/config.ts';
import { pageNames } from '../shared/pages.ts';
import type { CapturedPage } from '../shared/types.ts';
import { useShowcase } from './store.ts';

/** What the user should know about the capture. Scrolls in itself, so the preview stays put. */
export function Notices() {
  const pages = useShowcase((state) => state.pages);
  const failedPages = useShowcase((state) => state.failedPages);
  const sceneError = useShowcase((state) => state.sceneError);
  const names = pageNames(pages);
  /** The names of the pages a notice is about. */
  const named = (isAffected: (captured: CapturedPage) => boolean) =>
    names.filter((_, i) => isAffected(pages[i]!)).join(', ');
  const truncated = named((captured) => captured.isTruncated);
  const stillAnimations = named((captured) => captured.skippedRegionCount > 0);
  const hasAny = failedPages.length > 0 || truncated || stillAnimations || sceneError;

  return (
    <div
      className="notices"
      // Reachable by keyboard, to scroll it.
      {...(hasAny ? { role: 'group', 'aria-label': 'Notices', tabIndex: 0 } : {})}
    >
      {sceneError && (
        <p className="error" role="alert">
          Preview problem: {sceneError}
        </p>
      )}
      {failedPages.map((failure) => (
        <p key={failure} className="error" role="status">
          Could not capture {failure}
        </p>
      ))}
      {truncated && (
        <p role="status">
          {truncated} is very long, so only about the first{' '}
          {MAX_PAGE_HEIGHT_CSS_PX.toLocaleString('en-US')} pixels were captured.
        </p>
      )}
      {stillAnimations && (
        <p role="status">
          Some animations on {stillAnimations} could not be recorded, so they stay still in the
          video.
        </p>
      )}
    </div>
  );
}
