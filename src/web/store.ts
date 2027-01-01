import { create } from 'zustand';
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
  shots: Shot[];
  background: Background;
  isCapturing: boolean;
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
  addShot(templateId: string): void;
  removeShot(shotId: string): void;
  setBackground(background: Background): void;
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

  return {
    pages: [],
    shots: [],
    background: 'dark',
    isCapturing: false,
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
      set({ isCapturing: true, captureError: null, captureStep: '' });
      const progress = setInterval(
        () => void captureMessage().then((captureStep) => set({ captureStep })),
        PROGRESS_INTERVAL_MS,
      );
      try {
        const page = await capturePage(url);
        playhead.seconds = 0;
        set({
          pages: [page],
          shots: get().shots.map((shot) => ({ ...shot, pageId: page.id })),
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
      } finally {
        clearInterval(progress);
      }
    },

    addShot(templateId) {
      if (isExporting(get())) return;
      const { shots, pages } = get();
      const pageId = pages[0]?.id;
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
      set({ background, exportState: { status: 'idle' } });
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
