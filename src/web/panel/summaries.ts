/** What each group of the panel says about itself while closed. Pure. */
import type { Background } from '../scene/background.ts';
import type { Suggestion } from '../scene/suggest-colours.ts';
import type { ExportState } from '../store.ts';

interface PagesState {
  pages: number;
  isCapturing: boolean;
  isAddingPage: boolean;
  isChoosing: boolean;
  addError: string | null;
  captureError: string | null;
}

const counted = (count: number, thing: string) => `${count} ${thing}${count === 1 ? '' : 's'}`;

export function pagesSummary(state: PagesState): string {
  if (state.isAddingPage) return 'Adding a page';
  if (state.isCapturing) return 'Capturing';
  if (state.captureError) return 'Capture failed';
  if (state.isChoosing) return 'Choose pages';
  if (state.addError) return 'Page not added';
  return counted(state.pages, 'page');
}

export function shotsSummary(shots: number): string {
  return shots === 0 ? 'No shots' : counted(shots, 'shot');
}

interface LookState {
  background: Background;
  isCustom: boolean;
  suggestions: readonly Suggestion[];
}

export function lookSummary({ background, isCustom, suggestions }: LookState): string {
  if (isCustom) return 'Custom';
  if (background === 'white') return 'White';
  if (background === 'dark') return 'Dark';
  return suggestions.find(({ colour }) => colour === background)?.name ?? 'Custom';
}

interface ExportSummaryState {
  shots: number;
  /** The preview is there to be filmed. */
  isReady: boolean;
  exportState: ExportState;
}

export function exportSummary({ shots, isReady, exportState }: ExportSummaryState): string {
  if (exportState.status === 'running') return `Exporting ${exportState.percent}%`;
  if (exportState.status === 'done') return 'Video ready';
  if (exportState.status === 'failed') return 'Failed';
  if (shots === 0) return 'Needs a shot';
  return isReady ? 'Ready' : 'Waiting';
}
