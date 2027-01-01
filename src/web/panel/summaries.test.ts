import { describe, expect, it } from 'vitest';
import { exportSummary, lookSummary, pagesSummary, shotsSummary } from './summaries.ts';

const idle = {
  pages: 3,
  isCapturing: false,
  isAddingPage: false,
  isChoosing: false,
  captureStep: '',
  addError: null,
  captureError: null,
};

describe('what a closed group says', () => {
  it('counts pages and shots', () => {
    expect(pagesSummary(idle)).toBe('3 pages');
    expect(pagesSummary({ ...idle, pages: 1 })).toBe('1 page');
    expect(shotsSummary(0)).toBe('No shots');
    expect(shotsSummary(1)).toBe('1 shot');
    expect(shotsSummary(4)).toBe('4 shots');
  });

  it('shows that a page is on its way, or did not arrive', () => {
    expect(pagesSummary({ ...idle, isCapturing: true, isAddingPage: true })).toBe('Adding a page');
    expect(pagesSummary({ ...idle, isCapturing: true })).toBe('Capturing');
    expect(pagesSummary({ ...idle, isChoosing: true })).toBe('Choose pages');
    expect(pagesSummary({ ...idle, addError: 'No.' })).toBe('Page not added');
    expect(pagesSummary({ ...idle, captureError: 'No.' })).toBe('Capture failed');
  });

  it('names the background', () => {
    const suggestions = [{ name: 'Deep blue', colour: '#102040' as const }];
    const look = { isCustom: false, suggestions };
    expect(lookSummary({ ...look, background: 'white' })).toBe('White');
    expect(lookSummary({ ...look, background: 'dark' })).toBe('Dark');
    expect(lookSummary({ ...look, background: '#102040' })).toBe('Deep blue');
    expect(lookSummary({ ...look, background: '#102040', isCustom: true })).toBe('Custom');
  });

  it('says how far the export is', () => {
    const ready = { shots: 2, isReady: true, exportState: { status: 'idle' as const } };
    expect(exportSummary(ready)).toBe('Ready');
    expect(exportSummary({ ...ready, shots: 0 })).toBe('Needs a shot');
    expect(exportSummary({ ...ready, isReady: false })).toBe('Waiting');
    expect(exportSummary({ ...ready, exportState: { status: 'running', percent: 42 } })).toBe(
      'Exporting 42%',
    );
    expect(exportSummary({ ...ready, exportState: { status: 'done', downloadUrl: '#' } })).toBe(
      'Video ready',
    );
    expect(exportSummary({ ...ready, exportState: { status: 'failed', message: 'x' } })).toBe(
      'Failed',
    );
  });
});
