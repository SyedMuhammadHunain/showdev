import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CapturedPage } from '../shared/types.ts';
import { capturePage, findPages } from './api.ts';
import { useShowcase } from './store.ts';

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
    expect(state().applyPickedBackground('white', [])).toBe('white');
    state().setBackground('dark');
    await state().addPage('/pricing');
    expect(state().applyPickedBackground('white', [])).toBe('dark');
    expect(state().background).toBe('dark');
  });

  it('is picked again for a new website', async () => {
    state().setBackground('white');
    await state().capture('https://b.test/');
    expect(state().applyPickedBackground('dark', [])).toBe('dark');
  });

  it('keeps a colour of the user\'s own', () => {
    expect(state().applyPickedBackground('white', [])).toBe('white');
    state().setCustomColour('#123456');
    expect(state().applyPickedBackground('white', [])).toBe('#123456');
    expect(state()).toMatchObject({ background: '#123456', isCustom: true });
  });

  it('keeps a chosen colour when pages change, and picks again for a new website', async () => {
    state().setCustomColour('#123456');
    await state().addPage('/pricing');
    state().removePage('page-1');
    expect(state().applyPickedBackground('white', [])).toBe('#123456');
    await state().capture('https://b.test/');
    expect(state().applyPickedBackground('white', [])).toBe('white');
    // The colour is still there to go back to.
    expect(state()).toMatchObject({ isCustom: false, customColour: '#123456' });
  });

  it('drops a finished export, and cannot change during one', () => {
    useShowcase.setState({ exportState: { status: 'done', downloadUrl: '/x' } });
    state().setCustomColour('#123456');
    expect(state().exportState).toEqual({ status: 'idle' });
    useShowcase.setState({ exportState: { status: 'running', percent: 0 } });
    state().setCustomColour('#654321');
    expect(state().background).toBe('#123456');
  });

  it('remembers what the edge of the pages is like', () => {
    state().applyPickedBackground('white', [[0, 0, 0], [0, 0, 0]]);
    expect(state().edge).toEqual([{ colour: [0, 0, 0], count: 2 }]);
  });

  const blueSite = [
    { colour: [255, 255, 255] as [number, number, number], count: 90 },
    { colour: [37, 99, 235] as [number, number, number], count: 10 },
  ];
  const whiteEdge: [number, number, number][] = [[255, 255, 255]];

  it('offers colours from the pages without applying one', () => {
    state().applyPickedBackground('dark', whiteEdge, blueSite);
    expect(state().suggestions.length).toBeGreaterThan(0);
    expect(state().background).toBe('dark');
  });

  it('keeps a chosen suggestion as the user\'s own colour once the pages no longer give it', () => {
    state().applyPickedBackground('dark', whiteEdge, blueSite);
    const { colour } = state().suggestions[0]!;
    state().setBackground(colour);
    state().applyPickedBackground('dark', whiteEdge, blueSite);
    expect(state()).toMatchObject({ background: colour, isCustom: false });
    state().applyPickedBackground('dark', whiteEdge, [{ colour: [255, 255, 255], count: 1 }]);
    expect(state()).toMatchObject({ background: colour, isCustom: true, customColour: colour });
  });

  it('forgets the suggestions of the old website on a new capture', async () => {
    state().applyPickedBackground('dark', whiteEdge, blueSite);
    await state().capture('https://b.test/');
    expect(state().suggestions).toEqual([]);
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

describe('the open group of the panel', () => {
  it('is Shots after a capture of a website', () => {
    expect(state().openGroup).toBe('shots');
  });

  it('is one at a time, and closes on a second press', () => {
    state().toggleGroup('look');
    expect(state().openGroup).toBe('look');
    state().toggleGroup('look');
    expect(state().openGroup).toBeNull();
  });

  it('does not change by itself for a new shot, page or background', async () => {
    state().toggleGroup('look');
    state().addShot('orbit');
    await state().addPage('/pricing');
    state().setBackground('white');
    state().removePage(state().pages[1]!.id);
    expect(state().openGroup).toBe('look');
  });

  it('is Shots again after a capture of another website, not after a failed one', async () => {
    state().toggleGroup('pages');
    vi.mocked(capturePage).mockRejectedValueOnce(new Error('No.'));
    await state().capture('https://b.test/');
    expect(state().openGroup).toBe('pages');
    await state().capture('https://c.test/');
    expect(state().openGroup).toBe('shots');
  });
});
