import { create } from 'zustand';
import { MAX_PAGES, pageLink } from '../shared/pages.ts';
import { shotStartSeconds } from '../shared/timeline/index.ts';
import type { CapturedPage, Shot } from '../shared/types.ts';
import { captureMessage, capturePage } from './api.ts';
import { exportVideo } from './export/export-video.ts';
import type { Background } from './scene/background.ts';
import type { ShowcaseHandle } from './scene/handle.ts';

/**
 * Where Play starts from. Kept outside the store because the playback loop writes it on every
 * frame, which must not notify React.
 */
export const playhead = { seconds: 0 };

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
  isCapturing: boolean;
  /** The running capture is of one more page, not of a new website. */
  isAddingPage: boolean;
  addError: string | null;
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

  capture(url: string): Promise<void>;
  addPage(link: string): Promise<void>;
  removePage(pageId: string): void;
  chooseShotPage(pageId: string): void;
  setShotPage(shotId: string, pageId: string): void;
  addShot(templateId: string): void;
  removeShot(shotId: string): void;
  setBackground(background: Background): void;
  /** Takes the background picked from the pages, and returns the one to show. */
  applyPickedBackground(picked: Background): Background;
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

  return {
    pages: [],
    shots: [],
    siteUrl: '',
    shotPageId: null,
    background: 'dark',
    isBackgroundChosen: false,
    isCapturing: false,
    isAddingPage: false,
    addError: null,
    captureError: null,
    captureStep: '',
    handle: null,
    sceneError: null,
    isPlaying: false,
    activeShotId: null,
    previewSeconds: 0,
    exportState: { status: 'idle' },

    async capture(url) {
      if (get().isCapturing || isExporting(get())) return;
      set({ isCapturing: true, captureError: null, addError: null });
      try {
        const page = await withProgress(() => capturePage(url));
        playhead.seconds = 0;
        set({
          pages: [page],
          siteUrl: page.sourceUrl,
          shotPageId: page.id,
          shots: get().shots.map((shot) => ({ ...shot, pageId: page.id })),
          isBackgroundChosen: false,
          isCapturing: false,
          handle: null,
          sceneError: null,
          isPlaying: false,
          activeShotId: null,
          previewSeconds: 0,
          exportState: { status: 'idle' },
        });
      } catch (error) {
        set({ isCapturing: false, captureError: messageOf(error) });
      }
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
      if (isExporting(get()) || get().background === background) return;
      // A finished video still shows the other background.
      set({ background, isBackgroundChosen: true, exportState: { status: 'idle' } });
    },

    applyPickedBackground(picked) {
      const { isBackgroundChosen, background } = get();
      if (isBackgroundChosen) return background;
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
