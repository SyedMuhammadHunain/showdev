import {
  BufferGeometry,
  Float32BufferAttribute,
  MeshBasicMaterial,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { LOOP_FRAMES, VIDEO_FPS } from '../../shared/config.ts';
import type { CapturedPage, MovingRegion } from '../../shared/types.ts';
import { bitmapTexture, isNear, loadBitmap } from './tile-store.ts';

/** Decoded frames kept ahead of the current one. Each can take 20 MB, so only a few. */
const FRAMES_AHEAD = 6;
/** Fades each recording's edges into the still page, which hides small differences. */
const FEATHER_PX = 24;

interface Frame {
  bitmap: ImageBitmap | null;
  loaded: Promise<void>;
}

/** Plays the recorded loops of the page's own animations, as pictures laid over the page. */
export class RegionStore {
  readonly players: RegionPlayer[];

  constructor(page: CapturedPage, renderer: WebGLRenderer, onChange: () => void) {
    this.players = page.regions.map((region) => new RegionPlayer(page, region, renderer, onChange));
  }

  /**
   * Shows the frames for `seconds` where loaded, and loads what is needed next. A null
   * `aimHeight` means the page is out of sight.
   */
  show(seconds: number, aimHeight: number | null): void {
    for (const player of this.players) player.show(frameAt(seconds), aimHeight);
  }

  /** Resolves once `show` with the same arguments will display every frame it needs. */
  async ready(seconds: number, aimHeight: number | null): Promise<void> {
    await Promise.all(this.players.map((player) => player.ready(frameAt(seconds), aimHeight)));
  }

  dispose(): void {
    this.players.forEach((player) => player.dispose());
  }
}

/** The recorded frame to show at a time in the video. */
export function frameAt(seconds: number): number {
  // Rounding first keeps times computed as frame / fps on their own frame.
  return Math.floor(Math.round(seconds * VIDEO_FPS * 1000) / 1000) % LOOP_FRAMES;
}

class RegionPlayer {
  readonly geometry: BufferGeometry;
  readonly material = new MeshBasicMaterial({
    toneMapped: false,
    transparent: true,
    vertexColors: true,
    depthWrite: false,
    // Lies exactly on the page, so it must win the depth test against it.
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -4,
  });
  private readonly frames = new Map<number, Frame>();
  private texture: Texture | null = null;
  private shownFrame = -1;
  private isDisposed = false;
  private readonly page: CapturedPage;
  private readonly region: MovingRegion;
  private readonly renderer: WebGLRenderer;
  private readonly onChange: () => void;

  constructor(
    page: CapturedPage,
    region: MovingRegion,
    renderer: WebGLRenderer,
    onChange: () => void,
  ) {
    this.page = page;
    this.region = region;
    this.renderer = renderer;
    this.onChange = onChange;
    this.geometry = featheredRectangle(page, region);
    this.material.visible = false;
  }

  show(frame: number, aimHeight: number | null): void {
    if (!this.isNear(aimHeight)) {
      this.release();
      return;
    }
    const wanted = new Set<number>();
    for (let i = 0; i <= FRAMES_AHEAD; i += 1) wanted.add((frame + i) % LOOP_FRAMES);
    this.keepOnly(wanted);
    for (const i of wanted) this.load(i);

    const bitmap = this.frames.get(frame)?.bitmap;
    if (!bitmap || this.shownFrame === frame) return;
    this.shownFrame = frame;
    if (this.texture) {
      this.texture.image = bitmap;
      this.texture.needsUpdate = true;
    } else {
      this.texture = bitmapTexture(bitmap, this.renderer);
      this.material.map = this.texture;
      this.material.visible = true;
      this.material.needsUpdate = true;
    }
    // Uploaded now, because the bitmap may be closed before the next draw.
    this.renderer.initTexture(this.texture);
  }

  async ready(frame: number, aimHeight: number | null): Promise<void> {
    if (!this.isNear(aimHeight) || this.shownFrame === frame) return;
    this.load(frame);
    await this.frames.get(frame)?.loaded;
  }

  dispose(): void {
    this.isDisposed = true;
    this.release();
    this.material.dispose();
    this.geometry.dispose();
  }

  /** Frees the pictures and shows the still page again. Across six pages these add up. */
  private release(): void {
    this.keepOnly(new Set());
    this.texture?.dispose();
    this.texture = null;
    this.shownFrame = -1;
    this.material.map = null;
    this.material.visible = false;
  }

  private isNear(aimHeight: number | null): boolean {
    if (aimHeight === null) return false;
    return isNear(this.page, this.region.topPx, this.region.heightPx, aimHeight);
  }

  private keepOnly(wanted: ReadonlySet<number>): void {
    for (const [i, frame] of this.frames) {
      if (wanted.has(i)) continue;
      this.frames.delete(i);
      frame.bitmap?.close();
    }
  }

  private load(i: number): void {
    if (this.frames.has(i)) return;
    const url = `/api/captures/${this.page.id}/${this.region.name}/${i}.jpg`;
    const frame: Frame = {
      bitmap: null,
      loaded: loadBitmap(url).then((bitmap) => {
        if (this.isDisposed || this.frames.get(i) !== frame) return bitmap.close();
        frame.bitmap = bitmap;
        this.onChange();
      }),
    };
    this.frames.set(i, frame);
    frame.loaded.catch(() => {
      if (this.frames.get(i) === frame) this.frames.delete(i);
    });
  }
}

/** 4 x 4 points: the outer ring is transparent, the inner one is opaque. */
function featheredRectangle(page: CapturedPage, region: MovingRegion): BufferGeometry {
  const { leftPx, topPx, widthPx, heightPx } = region;
  const stops = (size: number) => {
    const feather = Math.min(FEATHER_PX, size / 3) / size;
    return [0, feather, 1 - feather, 1];
  };
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  stops(heightPx).forEach((v, row) => {
    stops(widthPx).forEach((u, column) => {
      positions.push(
        (leftPx + u * widthPx) / page.widthPx - 0.5,
        (page.heightPx / 2 - (topPx + v * heightPx)) / page.widthPx,
        0,
      );
      uvs.push(u, 1 - v);
      const isInner = row % 3 !== 0 && column % 3 !== 0;
      colors.push(1, 1, 1, isInner ? 1 : 0);
      if (row === 0 || column === 0) return;
      const at = row * 4 + column;
      indices.push(at - 5, at - 1, at - 4, at - 4, at - 1, at);
    });
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 4));
  geometry.setIndex(indices);
  return geometry;
}
