import { advance, createRoot, flushSync, type RootStore } from '@react-three/fiber';
import { createRef } from 'react';
import { PerspectiveCamera, type Group, type WebGLRenderer } from 'three';
import { VIDEO_HEIGHT_PX, VIDEO_WIDTH_PX } from '../../shared/config.ts';
import { cardAt, sequenceSecondsAt, type VideoCards } from '../../shared/timeline/cards.ts';
import { placePages, totalSeconds, VERTICAL_FOV_DEGREES } from '../../shared/timeline/index.ts';
import type { CapturedPage, Shot } from '../../shared/types.ts';
import type { Background } from './background.ts';
import { createCardLayer } from './card-layer.ts';
import type { PageModel } from './page-model.ts';
import type { RegionStore } from './region-store.ts';
import { SceneContent } from './scene-content.tsx';
import type { TileStore } from './tile-store.ts';
import { aimHeights, applyView } from './view.ts';

/** How far ahead of playback tiles are loaded. */
const LOOKAHEAD_SECONDS = 1;

export interface ShownPage {
  model: PageModel;
  tiles: TileStore;
  regions: RegionStore;
}

export interface ShowcaseRig {
  canvas: HTMLCanvasElement;
  renderer: WebGLRenderer;
  /** The pages loaded so far. */
  show(next: readonly ShownPage[]): void;
  /** Every page of the video, which decides where each stands, and the shots that film them. */
  setSequence(pages: readonly CapturedPage[], shots: readonly Shot[]): void;
  setBackground(background: Background): void;
  setCards(cards: VideoCards): void;
  /** Times are of the video, cards included. */
  renderAt(seconds: number): void;
  prepare(seconds: number): Promise<void>;
  /** Draws the last requested time again, e.g. after a texture arrived. */
  redraw(): void;
  dispose(): void;
}

/**
 * Owns one canvas and its R3F root. `<Canvas>` is not used because it sizes the drawing buffer to
 * its container; a root configured by hand keeps it at video size whatever the layout does.
 * Throws when WebGL is unavailable.
 */
export function createShowcaseRig(
  host: HTMLElement,
  initialPages: readonly CapturedPage[],
  initialShots: readonly Shot[],
  initialCards: VideoCards,
): ShowcaseRig {
  const canvas = document.createElement('canvas');
  const root = createRoot(canvas);
  const configured = root.configure({
    frameloop: 'never',
    dpr: 1,
    size: { width: VIDEO_WIDTH_PX, height: VIDEO_HEIGHT_PX, top: 0, left: 0 },
    flat: true,
    gl: {
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
      // R3F asks for 'high-performance', which comes out black in Chrome with Vulkan on some GPUs.
      powerPreference: 'default',
    },
    camera: { fov: VERTICAL_FOV_DEGREES, near: 0.05, far: 100 },
  });
  if (configured.status === 'rejected') {
    configured.catch(() => {});
    root.unmount();
    throw new Error('Could not start 3D rendering. WebGL may be unavailable in this browser.');
  }
  // R3F has just written pixel sizes into the style; replace them so only the CSS box scales.
  canvas.style.display = 'block';
  canvas.style.width = '100%';
  canvas.style.height = 'auto';
  canvas.style.aspectRatio = `${VIDEO_WIDTH_PX} / ${VIDEO_HEIGHT_PX}`;
  host.appendChild(canvas);

  const pivotRef = createRef<Group>();
  const contentRef = createRef<Group>();
  let shown: readonly ShownPage[] = [];
  let pages = initialPages;
  let shots = initialShots;
  let background: Background = 'dark';
  let cards = initialCards;
  const cardLayer = createCardLayer();
  let lastSeconds = 0;
  let disposed = false;
  let store: RootStore | null = null;

  /** Each loaded page with its aim height now and shortly after, null when out of sight. */
  function inSight(seconds: number) {
    const now = aimHeights(pages, shots, seconds);
    const soon = aimHeights(pages, shots, seconds + LOOKAHEAD_SECONDS);
    return shown.flatMap((page) => {
      const i = pages.findIndex(({ id }) => id === page.model.page.id);
      return i < 0 ? [] : [{ ...page, height: now[i]!, nextHeight: soon[i]! }];
    });
  }

  function want({ tiles, height, nextHeight }: ReturnType<typeof inSight>[number]): void {
    tiles.want([height, nextHeight].filter((y) => y !== null));
  }

  /** The card and where the shots are at a time of the video. */
  function timeAt(videoSeconds: number) {
    const shotsSeconds = totalSeconds(shots, pages);
    return {
      seconds: sequenceSecondsAt(videoSeconds, shotsSeconds, cards),
      card: cardAt(videoSeconds, shotsSeconds, cards),
    };
  }

  async function prepare(videoSeconds: number): Promise<void> {
    if (shown.length === 0) return;
    // Each arriving picture redraws. At the old time, that would drop the ones loaded for this time.
    lastSeconds = videoSeconds;
    const { seconds } = timeAt(videoSeconds);
    await Promise.all(
      inSight(seconds).flatMap((page) => {
        want(page);
        const { tiles, regions, height, nextHeight } = page;
        // The lookahead's tiles too: pulled back in mid-flight the camera can see them, and a
        // picture that may or may not have arrived would make two exports differ.
        const heights = [height, nextHeight].filter((y) => y !== null);
        return [...heights.map((y) => tiles.ready(y)), regions.ready(seconds, height)];
      }),
    );
  }

  function renderAt(videoSeconds: number): void {
    if (disposed || !store) return;
    lastSeconds = videoSeconds;
    const { seconds, card } = timeAt(videoSeconds);
    for (const page of inSight(seconds)) {
      want(page);
      page.regions.show(seconds, page.height);
    }
    const state = store.getState();
    const camera = state.camera;
    const pivot = pivotRef.current;
    const content = contentRef.current;
    if (shown.length > 0 && pivot && content && camera instanceof PerspectiveCamera) {
      applyView({ camera, pivot, content }, pages, shots, seconds);
    }
    cardLayer.show(card, card && cards[card.kind], background);
    advance(videoSeconds, false, state);
  }

  function commit(): void {
    const places = placePages(pages);
    const placed = shown.flatMap(({ model, regions }) => {
      const place = places[pages.findIndex(({ id }) => id === model.page.id)];
      if (!place) return [];
      model.setBackground(background);
      return [{ model, regions, position: [place.x, place.y, 0] as [number, number, number] }];
    });
    // Committed synchronously so the meshes exist before the next renderAt.
    flushSync(() => {
      store = root.render(
        <SceneContent
          pages={placed}
          background={background}
          cardMesh={cardLayer.mesh}
          pivotRef={pivotRef}
          contentRef={contentRef}
        />,
      );
    });
    renderAt(lastSeconds);
  }

  commit();

  return {
    canvas,
    get renderer() {
      return store!.getState().gl;
    },
    show(next) {
      if (disposed) return;
      shown = next;
      commit();
    },
    setSequence(nextPages, nextShots) {
      const isMoved = nextPages !== pages;
      pages = nextPages;
      shots = nextShots;
      if (isMoved) commit();
      else renderAt(lastSeconds);
    },
    setBackground(next) {
      if (disposed || next === background) return;
      background = next;
      commit();
    },
    setCards(next) {
      cards = next;
      renderAt(lastSeconds);
    },
    renderAt,
    prepare,
    redraw: () => renderAt(lastSeconds),
    dispose() {
      disposed = true;
      root.unmount();
      cardLayer.dispose();
      canvas.remove();
    },
  };
}
