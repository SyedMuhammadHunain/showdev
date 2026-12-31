import { advance, createRoot, flushSync, type RootStore } from '@react-three/fiber';
import { createRef } from 'react';
import { PerspectiveCamera, type Group, type WebGLRenderer } from 'three';
import { VIDEO_HEIGHT_PX, VIDEO_WIDTH_PX } from '../../shared/config.ts';
import type { Shot } from '../../shared/types.ts';
import type { Background } from './background.ts';
import type { PageModel } from './page-model.ts';
import type { RegionStore } from './region-store.ts';
import { SceneContent } from './scene-content.tsx';
import type { TileStore } from './tile-store.ts';
import { applyView, cameraFor } from './view.ts';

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
  show(next: ShownPage | null): void;
  setShots(shots: readonly Shot[]): void;
  setBackground(background: Background): void;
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
export function createShowcaseRig(host: HTMLElement, initialShots: readonly Shot[]): ShowcaseRig {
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
    camera: { fov: 35, near: 0.05, far: 100 },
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
  let model: PageModel | null = null;
  let tiles: TileStore | null = null;
  let regions: RegionStore | null = null;
  let shots = initialShots;
  let background: Background = 'dark';
  let lastSeconds = 0;
  let disposed = false;
  let store: RootStore | null = null;

  function aimHeight(page: PageModel['page'], seconds: number): number {
    return cameraFor(page, shots, seconds).target[1];
  }

  async function prepare(seconds: number): Promise<void> {
    if (!model || !tiles || !regions) return;
    // Each arriving picture redraws. At the old time, that would drop the ones loaded for this time.
    lastSeconds = seconds;
    const height = aimHeight(model.page, seconds);
    tiles.want([height, aimHeight(model.page, seconds + LOOKAHEAD_SECONDS)]);
    await Promise.all([tiles.ready(height), regions.ready(seconds, height)]);
  }

  function renderAt(seconds: number): void {
    if (disposed || !store) return;
    lastSeconds = seconds;
    if (model && tiles && regions) {
      const height = aimHeight(model.page, seconds);
      tiles.want([height, aimHeight(model.page, seconds + LOOKAHEAD_SECONDS)]);
      regions.show(seconds, height);
    }
    const state = store.getState();
    const camera = state.camera;
    const pivot = pivotRef.current;
    const content = contentRef.current;
    if (model && pivot && content && camera instanceof PerspectiveCamera) {
      applyView({ camera, pivot, content }, model.page, shots, seconds);
    }
    advance(seconds, false, state);
  }

  function show(next: ShownPage | null): void {
    if (disposed) return;
    model = next?.model ?? null;
    tiles = next?.tiles ?? null;
    regions = next?.regions ?? null;
    commit();
  }

  function commit(): void {
    model?.setBackground(background);
    // Committed synchronously so the meshes exist before the next renderAt.
    flushSync(() => {
      store = root.render(
        <SceneContent
          model={model}
          regions={regions}
          background={background}
          pivotRef={pivotRef}
          contentRef={contentRef}
        />,
      );
    });
    renderAt(lastSeconds);
  }

  show(null);

  return {
    canvas,
    get renderer() {
      return store!.getState().gl;
    },
    show,
    setShots(next) {
      shots = next;
      renderAt(lastSeconds);
    },
    setBackground(next) {
      if (disposed || next === background) return;
      background = next;
      commit();
    },
    renderAt,
    prepare,
    redraw: () => renderAt(lastSeconds),
    dispose() {
      disposed = true;
      root.unmount();
      canvas.remove();
    },
  };
}
