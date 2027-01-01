import { create } from 'zustand';
import { MAX_PAGES, pageLink, TICKED_PAGES } from '../shared/pages.ts';
import { shotStartSeconds } from '../shared/timeline/index.ts';
import type { CapturedPage, PageChoice, Shot } from '../shared/types.ts';
import { captureMessage, capturePage, findPages } from './api.ts';
import { exportVideo } from './export/export-video.ts';
import {
  countColours,
  isColour,
  type Background,
  type Colour,
  type ColourCount,
  type Rgb,
} from './scene/background.ts';
import type { ShowcaseHandle } from './scene/handle.ts';
import { suggestColours, type Suggestion } from './scene/suggest-colours.ts';

/**
 * Where Play starts from. Kept outside the store because the playback loop writes it on every
 * frame, which must not notify React.
 */
export const playhead = { seconds: 0 };

/** The pages of a website, waiting for the user to choose which to capture. */
export interface FoundPages {
  siteUrl: string;
  choices: (PageChoice & { isTicked: boolean })[];
}

/** The four groups of the side panel, in the order of the work. */
export type GroupId = 'pages' | 'shots' | 'look' | 'export';

export type ExportState =
  | { status: 'idle' }
  | { status: 'running'; percent: number }
  | { status: 'done'; downloadUrl: string }
  | { status: 'failed'; message: string };

interface ShowcaseState {
  /** The pages of the video, left to right. Empty before the first capture. */
  pages: CapturedPage[];
  /** The link the user entered, which added paths start from. */
  siteUrl: string;
  /** The page a new shot films. */
  shotPageId: string | null;
  shots: Shot[];
  background: Background;
  /** A background the user picked stays when pages are added or removed. */
  isBackgroundChosen: boolean;
  /** The background is the user's own colour, which has its own controls. */
  isCustom: boolean;
  customColour: Colour;
  /** The colours down the sides of the pages, for judging what stands out from them. */
  edge: ColourCount[];
  /** Colours from the pages that they stand out from, offered and never applied. */
  suggestions: Suggestion[];
  isCapturing: boolean;
  /** The running capture is of one more page, not of a new website. */
  isAddingPage: boolean;
  addError: string | null;
  found: FoundPages | null;
  /** Which of several pages is being captured, e.g. "Page 2 of 4: Pricing". */
  capturePosition: string;
  /** Pages left out of the video, each with the reason. */
  failedPages: string[];
  captureError: string | null;
  captureStep: string;
  handle: ShowcaseHandle | null;
  sceneError: string | null;
  isPlaying: boolean;
  /** Set only during playback. */
  activeShotId: string | null;
  /** The frame the paused preview shows. Separate from the playhead: see addShot. */
  previewSeconds: number;
  exportState: ExportState;
  openGroup: GroupId | null;

  /** Opens a group of the panel, closing the others, or closes the open one. */
  toggleGroup(group: GroupId): void;
  /** Captures the website at `url`, asking first which pages when it has several. */
  capture(url: string): Promise<void>;
  toggleChoice(url: string): void;
  addChoice(link: string): void;
  cancelChoice(): void;
  captureChosen(): Promise<void>;
  addPage(link: string): Promise<void>;
  removePage(pageId: string): void;
  chooseShotPage(pageId: string): void;
  setShotPage(shotId: string, pageId: string): void;
  addShot(templateId: string): void;
  removeShot(shotId: string): void;
  setBackground(background: Background): void;
  setCustomColour(colour: Colour): void;
  /** Takes what was read from the pages, and returns the background to show. */
  applyPickedBackground(
    picked: Background,
    edgeColours: readonly Rgb[],
    pageColours?: readonly ColourCount[],
  ): Background;
  setHandle(handle: ShowcaseHandle | null): void;
  setSceneError(message: string): void;
  play(): void;
  pause(): void;
  finishPlayback(lastFrameSeconds: number): void;
  setActiveShot(shotId: string | null): void;
  startExport(): Promise<void>;
}

const PROGRESS_INTERVAL_MS = 500;

const isExporting = (state: ShowcaseState) => state.exportState.status === 'running';

export const useShowcase = create<ShowcaseState>()((set, get) => {
  /** While paused, shows the start of one shot and makes the next Play run the whole sequence. */
  function editShots(shots: Shot[], shownIndex: number): void {
    const { pages } = get();
    if (pages.length === 0) return;
    const isPlaying = get().isPlaying && shots.length > 0;
    if (!isPlaying) playhead.seconds = 0;
    set({
      shots,
      isPlaying,
      previewSeconds: shotStartSeconds(shots, pages, shownIndex),
      activeShotId: isPlaying ? get().activeShotId : null,
      exportState: { status: 'idle' },
    });
  }

  /** Keeps the UI told what the running capture is doing. */
  async function withProgress<T>(capture: () => Promise<T>): Promise<T> {
    set({ captureStep: '' });
    const progress = setInterval(
      () => void captureMessage().then((captureStep) => set({ captureStep })),
      PROGRESS_INTERVAL_MS,
    );
    try {
      return await capture();
    } finally {
      clearInterval(progress);
    }
  }

  /**
   * Replaces the video's pages with these, captured one after another. A page that fails is left
   * out and named; the old video stays only when every page fails.
   */
  async function captureSite(chosen: readonly PageChoice[], siteUrl: string): Promise<void> {
    const pages: CapturedPage[] = [];
    const failures: { name: string; message: string }[] = [];
    for (const [i, { url, name }] of chosen.entries()) {
      const isOneOfMany = chosen.length > 1;
      set({ capturePosition: isOneOfMany ? `Page ${i + 1} of ${chosen.length}: ${name}` : '' });
      try {
        pages.push(await withProgress(() => capturePage(url)));
      } catch (error) {
        failures.push({ name, message: messageOf(error) });
      }
    }
    set({ capturePosition: '' });
    const [first] = pages;
    if (!first) {
      set({ isCapturing: false, captureError: failures[0]!.message });
      return;
    }
    playhead.seconds = 0;
    set({
      pages,
      siteUrl,
      shotPageId: first.id,
      shots: get().shots.map((shot) => ({ ...shot, pageId: first.id })),
      found: null,
      failedPages: failures.map(({ name, message }) => `${name}: ${message}`),
      isBackgroundChosen: false,
      isCustom: false,
      edge: [],
      suggestions: [],
      isCapturing: false,
      handle: null,
      sceneError: null,
      isPlaying: false,
      activeShotId: null,
      previewSeconds: 0,
      exportState: { status: 'idle' },
      openGroup: 'shots',
    });
  }

  return {
    pages: [],
    shots: [],
    siteUrl: '',
    shotPageId: null,
    background: 'dark',
    isBackgroundChosen: false,
    isCustom: false,
    customColour: '#1d3a5f',
    edge: [],
    suggestions: [],
    isCapturing: false,
    isAddingPage: false,
    addError: null,
    found: null,
    capturePosition: '',
    failedPages: [],
    captureError: null,
    captureStep: '',
    handle: null,
    sceneError: null,
    isPlaying: false,
    activeShotId: null,
    previewSeconds: 0,
    exportState: { status: 'idle' },
    openGroup: null,

    toggleGroup: (group) => set({ openGroup: get().openGroup === group ? null : group }),

    async capture(url) {
      if (get().isCapturing || isExporting(get())) return;
      set({ isCapturing: true, captureError: null, addError: null, found: null, failedPages: [] });
      let pages: PageChoice[];
      try {
        pages = await withProgress(() => findPages(url));
      } catch (error) {
        set({ isCapturing: false, captureError: messageOf(error) });
        return;
      }
      const siteUrl = pages[0]!.url;
      if (pages.length === 1) return captureSite(pages, siteUrl);
      const choices = pages.map((page, i) => ({ ...page, isTicked: i < TICKED_PAGES }));
      set({ isCapturing: false, found: { siteUrl, choices } });
    },

    toggleChoice(url) {
      const { found, isCapturing } = get();
      if (!found || isCapturing) return;
      const isFull = found.choices.filter((choice) => choice.isTicked).length >= MAX_PAGES;
      const choices = found.choices.map((choice) =>
        choice.url === url ? { ...choice, isTicked: !choice.isTicked && !isFull } : choice,
      );
      set({ found: { ...found, choices } });
    },

    addChoice(link) {
      const { found, isCapturing } = get();
      if (!found || isCapturing || !link.trim()) return;
      const url = pageLink(link, found.siteUrl);
      if (!found.choices.some((choice) => choice.url === url)) {
        const added = { url, name: link.trim(), isTicked: false };
        set({ found: { ...found, choices: [...found.choices, added] } });
      }
      if (!get().found!.choices.find((choice) => choice.url === url)!.isTicked) {
        get().toggleChoice(url);
      }
    },

    cancelChoice() {
      if (!get().isCapturing) set({ found: null, captureError: null });
    },

    async captureChosen() {
      const { found, isCapturing } = get();
      if (!found || isCapturing || isExporting(get())) return;
      const chosen = found.choices.filter((choice) => choice.isTicked);
      if (chosen.length === 0) return;
      set({ isCapturing: true, captureError: null, addError: null, failedPages: [] });
      await captureSite(chosen, found.siteUrl);
    },

    async addPage(link) {
      const { pages, siteUrl, isCapturing } = get();
      if (isCapturing || isExporting(get())) return;
      if (pages.length === 0 || pages.length >= MAX_PAGES) return;
      set({ isCapturing: true, isAddingPage: true, addError: null });
      try {
        const page = await withProgress(() => capturePage(pageLink(link, siteUrl)));
        set({
          pages: [...get().pages, page],
          shotPageId: page.id,
          handle: null,
          sceneError: null,
          isPlaying: false,
          activeShotId: null,
          exportState: { status: 'idle' },
        });
      } catch (error) {
        set({ addError: messageOf(error) });
      } finally {
        set({ isCapturing: false, isAddingPage: false });
      }
    },

    removePage(pageId) {
      if (isExporting(get()) || get().pages.length < 2) return;
      const pages = get().pages.filter((page) => page.id !== pageId);
      const shots = get().shots.filter((shot) => shot.pageId !== pageId);
      const shotPageId = get().shotPageId === pageId ? pages[0]!.id : get().shotPageId;
      playhead.seconds = 0;
      // One update, so that no shot is ever without its page.
      set({
        pages,
        shots,
        shotPageId,
        sceneError: null,
        isPlaying: false,
        activeShotId: null,
        previewSeconds: 0,
        exportState: { status: 'idle' },
      });
    },

    chooseShotPage: (shotPageId) => set({ shotPageId }),

    setShotPage(shotId, pageId) {
      if (isExporting(get())) return;
      const { shots } = get();
      const index = shots.findIndex((shot) => shot.id === shotId);
      if (index < 0) return;
      editShots(
        shots.map((shot) => (shot.id === shotId ? { ...shot, pageId } : shot)),
        index,
      );
    },

    addShot(templateId) {
      if (isExporting(get())) return;
      const { shots, shotPageId: pageId } = get();
      if (!pageId) return;
      editShots([...shots, { id: crypto.randomUUID(), templateId, pageId }], shots.length);
    },

    removeShot(shotId) {
      if (isExporting(get())) return;
      const { shots } = get();
      const index = shots.findIndex((shot) => shot.id === shotId);
      if (index < 0) return;
      const remaining = shots.filter((shot) => shot.id !== shotId);
      // Show the shot that took the removed one's place, or the new last shot.
      editShots(remaining, Math.max(0, Math.min(index, remaining.length - 1)));
    },

    setBackground(background) {
      if (isExporting(get())) return;
      if (get().background === background && !get().isCustom) return;
      // A finished video still shows the other background.
      set({
        background,
        isCustom: false,
        isBackgroundChosen: true,
        exportState: { status: 'idle' },
      });
    },

    setCustomColour(colour) {
      if (isExporting(get())) return;
      set({
        background: colour,
        customColour: colour,
        isCustom: true,
        isBackgroundChosen: true,
        exportState: { status: 'idle' },
      });
    },

    applyPickedBackground(picked, edgeColours, pageColours = []) {
      const edge = countColours(edgeColours);
      const suggestions = suggestColours(pageColours, edge);
      set({ edge, suggestions });
      const { isBackgroundChosen, isCustom, background } = get();
      if (isBackgroundChosen) {
        // A suggestion that is no longer offered stays, under the user's own colour.
        const isOffered = suggestions.some(({ colour }) => colour === background);
        if (!isCustom && isColour(background) && !isOffered) {
          set({ isCustom: true, customColour: background });
        }
        return background;
      }
      if (picked !== background) set({ background: picked, exportState: { status: 'idle' } });
      return picked;
    },

    setHandle: (handle) => set({ handle, ...(handle ? {} : { isPlaying: false }) }),
    setSceneError: (sceneError) => set({ sceneError, isPlaying: false, activeShotId: null }),

    play() {
      const { handle, shots } = get();
      if (handle && shots.length > 0 && !isExporting(get())) set({ isPlaying: true });
    },

    pause() {
      if (!get().isPlaying) return;
      set({ isPlaying: false, activeShotId: null, previewSeconds: playhead.seconds });
    },

    finishPlayback(lastFrameSeconds) {
      playhead.seconds = 0;
      set({ isPlaying: false, activeShotId: null, previewSeconds: lastFrameSeconds });
    },

    setActiveShot: (activeShotId) => set({ activeShotId }),

    async startExport() {
      const { handle, shots, pages, isCapturing } = get();
      if (!handle || shots.length === 0 || isCapturing || isExporting(get())) return;
      get().pause();
      set({ exportState: { status: 'running', percent: 0 } });
      try {
        const { downloadUrl } = await exportVideo({
          handle,
          shots,
          pages,
          onProgress: (fraction) =>
            set({ exportState: { status: 'running', percent: Math.floor(fraction * 100) } }),
        });
        set({ exportState: { status: 'done', downloadUrl } });
        startDownload(downloadUrl);
      } catch (error) {
        set({ exportState: { status: 'failed', message: messageOf(error) } });
      }
    },
  };
});

function startDownload(url: string): void {
  const link = document.createElement('a');
  link.href = url;
  link.download = '';
  link.click();
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong.';
}
