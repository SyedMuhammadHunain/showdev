import { beforeEach, describe, expect, it, vi } from 'vitest';
import { videoCards } from '../shared/cards.ts';
import { cardAt } from '../shared/timeline/cards.ts';
import type { CapturedPage } from '../shared/types.ts';
import { capturePage, findPages } from './api.ts';
import { playhead, useShowcase } from './store.ts';

vi.mock('./api.ts', () => ({
  capturePage: vi.fn(),
  findPages: vi.fn(),
  captureMessage: vi.fn(async () => ''),
}));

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
  vi.mocked(capturePage)
    .mockReset()
    .mockImplementation(async (url) => captured(url));
  // A website without other pages, unless a test says otherwise.
  vi.mocked(findPages)
    .mockReset()
    .mockImplementation(async (url) => [{ url, name: 'Home' }]);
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

describe('a website with several pages', () => {
  const site = ['', 'a', 'b', 'c', 'd', 'e', 'f'].map((path) => ({
    url: `https://b.test/${path}`,
    name: path || 'Home',
  }));
  const ticked = () => state().found!.choices.filter((choice) => choice.isTicked);

  beforeEach(async () => {
    vi.mocked(findPages).mockResolvedValue(site);
    vi.mocked(capturePage).mockClear();
    await state().capture('https://b.test/');
  });

  it('lists them with the first four ticked, and captures nothing yet', () => {
    expect(ticked().map((choice) => choice.name)).toEqual(['Home', 'a', 'b', 'c']);
    expect(capturePage).not.toHaveBeenCalled();
    expect(state().isCapturing).toBe(false);
  });

  it('allows six ticks at most', () => {
    for (const { url } of site.slice(4)) state().toggleChoice(url);
    expect(ticked()).toHaveLength(6);
  });

  it('takes a page that is not linked', () => {
    state().addChoice('/hidden');
    expect(state().found!.choices.at(-1)).toEqual({
      url: 'https://b.test/hidden',
      name: '/hidden',
      isTicked: true,
    });
  });

  it('captures the ticked pages one after another, saying which', async () => {
    const seen: string[] = [];
    let running = 0;
    vi.mocked(capturePage).mockImplementation(async (url) => {
      expect((running += 1)).toBe(1);
      seen.push(state().capturePosition);
      await Promise.resolve();
      running -= 1;
      return captured(url);
    });
    state().toggleChoice('https://b.test/a');
    await state().captureChosen();
    expect(seen).toEqual(['Page 1 of 3: Home', 'Page 2 of 3: b', 'Page 3 of 3: c']);
    expect(state().pages.map((page) => page.sourceUrl)).toEqual([
      'https://b.test/',
      'https://b.test/b',
      'https://b.test/c',
    ]);
    expect(state().found).toBeNull();
    expect(state().capturePosition).toBe('');
  });

  it('skips a page that fails, names it and keeps the others', async () => {
    vi.mocked(capturePage).mockImplementation(async (url) => {
      if (url.endsWith('/a')) throw new Error('The website answered with an error (404).');
      return captured(url);
    });
    await state().captureChosen();
    expect(state().pages).toHaveLength(3);
    expect(state().failedPages).toEqual(['a: The website answered with an error (404).']);
  });

  it('keeps the list and the old video when every page fails', async () => {
    vi.mocked(capturePage).mockRejectedValue(new Error('Down.'));
    await state().captureChosen();
    expect(state().captureError).toBe('Down.');
    expect(state().found).not.toBeNull();
    expect(state().pages.map((page) => page.sourceUrl)).toEqual(['https://a.test/']);
  });
});

describe('cards', () => {
  const shown = () => videoCards(state().cards, state().pages[0]);

  beforeEach(() => {
    state().addShot('orbit');
  });

  it('are off, then filled from the first page when switched on', () => {
    expect(shown().opening).toBeNull();
    state().setCard('opening', { isOn: true });
    expect(shown().opening).toEqual({ title: 'https://a.test/', line: '' });
  });

  it('shows the edited card in the paused preview and drops a finished export', () => {
    useShowcase.setState({ exportState: { status: 'done', downloadUrl: '/x' }, isPlaying: true });
    playhead.seconds = 3;
    state().setCard('opening', { isOn: true });
    expect(state().exportState).toEqual({ status: 'idle' });
    expect(state().isPlaying).toBe(false);
    expect(playhead.seconds).toBe(0);
    expect(cardAt(state().previewSeconds, 4, shown())).toMatchObject({ textOpacity: 1 });
  });

  it('shows the shot, not the card, after shots change', () => {
    state().setCard('opening', { isOn: true });
    state().addShot('orbit');
    expect(cardAt(state().previewSeconds, 9, shown())).toBeNull();
    state().removeShot(state().shots[1]!.id);
    expect(cardAt(state().previewSeconds, 4, shown())).toBeNull();
  });

  it('keeps typed text when pages change, and fills it again for a new website', async () => {
    state().setCard('opening', { isOn: true, line: 'Ada Quill' });
    state().setCard('opening', { title: 'My new site' });
    await state().addPage('/pricing');
    state().removePage('page-1');
    expect(shown().opening).toEqual({ title: 'My new site', line: 'Ada Quill' });
    await state().capture('https://b.test/');
    expect(shown().opening).toEqual({ title: 'https://b.test/', line: '' });
  });

  it('follows the first page while nothing was typed', async () => {
    state().setCard('opening', { isOn: true });
    await state().addPage('/pricing');
    state().removePage('page-1');
    expect(shown().opening!.title).toBe('https://a.test/pricing');
  });

  it('fills the closing card with the address, and shows it finished', () => {
    state().setCard('closing', { isOn: true });
    expect(shown().closing).toEqual({ title: 'https://a.test/', line: 'a.test' });
    expect(cardAt(state().previewSeconds, 4, shown())).toMatchObject({
      kind: 'closing',
      opacity: 1,
      textOpacity: 1,
    });
    state().addShot('orbit');
    expect(cardAt(state().previewSeconds, 9, shown())).toBeNull();
  });

  it('keeps the typed link when pages change, and fills it again for a new website', async () => {
    state().setCard('closing', { isOn: true, line: 'harbour.example' });
    await state().addPage('/pricing');
    state().removePage('page-1');
    expect(shown().closing!.line).toBe('harbour.example');
    await state().capture('https://b.test/');
    expect(shown().closing!.line).toBe('b.test');
    expect(shown().opening).toBeNull();
  });

  it('cannot be edited during an export', () => {
    useShowcase.setState({ exportState: { status: 'running', percent: 0 } });
    state().setCard('opening', { isOn: true });
    expect(shown().opening).toBeNull();
  });
});
