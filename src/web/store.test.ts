import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CapturedPage } from '../shared/types.ts';
import { capturePage } from './api.ts';
import { useShowcase } from './store.ts';

vi.mock('./api.ts', () => ({ capturePage: vi.fn(), captureMessage: vi.fn(async () => '') }));

let captures = 0;
const captured = (sourceUrl: string): CapturedPage => ({
  id: `page-${(captures += 1)}`,
  sourceUrl,
  title: sourceUrl,
  widthPx: 2880,
  heightPx: 8000,
  isTruncated: false,
  regions: [],
  skippedRegionCount: 0,
  tiles: [],
});

const state = () => useShowcase.getState();
const empty = useShowcase.getState();

beforeEach(async () => {
  captures = 0;
  useShowcase.setState(empty, true);
  vi.mocked(capturePage).mockReset().mockImplementation(async (url) => captured(url));
  await state().capture('https://a.test/');
});

describe('adding a page', () => {
  it('puts it after the others and picks it for new shots', async () => {
    state().addShot('orbit');
    await state().addPage('/pricing');
    expect(state().pages.map((page) => page.sourceUrl)).toEqual([
      'https://a.test/',
      'https://a.test/pricing',
    ]);
    state().addShot('orbit');
    expect(state().shots.map((shot) => shot.pageId)).toEqual(['page-1', 'page-2']);
  });

  it('keeps the other pages when it fails, and says why', async () => {
    vi.mocked(capturePage).mockRejectedValueOnce(new Error('The website answered with an error.'));
    await state().addPage('/nope');
    expect(state().pages).toHaveLength(1);
    expect(state().addError).toBe('The website answered with an error.');
    expect(state().isCapturing).toBe(false);
  });

  it('stops at six pages', async () => {
    for (let i = 0; i < 8; i += 1) await state().addPage(`/p${i}`);
    expect(state().pages).toHaveLength(6);
    expect(capturePage).toHaveBeenCalledTimes(6);
  });
});

describe('shots and pages', () => {
  beforeEach(async () => {
    await state().addPage('/pricing');
    state().chooseShotPage('page-1');
    state().addShot('orbit');
  });

  it('moves a shot to another page', () => {
    state().setShotPage(state().shots[0]!.id, 'page-2');
    expect(state().shots[0]!.pageId).toBe('page-2');
  });

  it('removes a page together with its shots', () => {
    state().chooseShotPage('page-2');
    state().addShot('orbit');
    state().removePage('page-2');
    expect(state().pages.map((page) => page.id)).toEqual(['page-1']);
    expect(state().shots.map((shot) => shot.pageId)).toEqual(['page-1']);
    expect(state().shotPageId).toBe('page-1');
  });

  it('keeps the last page', () => {
    state().removePage('page-2');
    state().removePage('page-1');
    expect(state().pages).toHaveLength(1);
  });

  it('moves the shots to the new website on a new capture', async () => {
    await state().capture('https://b.test/');
    expect(state().pages.map((page) => page.id)).toEqual(['page-3']);
    expect(state().shots.map((shot) => shot.pageId)).toEqual(['page-3']);
  });
});

describe('background', () => {
  it('follows the pages until the user chooses', async () => {
    expect(state().applyPickedBackground('white')).toBe('white');
    state().setBackground('dark');
    await state().addPage('/pricing');
    expect(state().applyPickedBackground('white')).toBe('dark');
    expect(state().background).toBe('dark');
  });

  it('is picked again for a new website', async () => {
    state().setBackground('white');
    await state().capture('https://b.test/');
    expect(state().applyPickedBackground('dark')).toBe('dark');
  });
});
