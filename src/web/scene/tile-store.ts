import { MeshBasicMaterial, SRGBColorSpace, Texture, type WebGLRenderer } from 'three';
import type { CapturedPage } from '../../shared/types.ts';
import { addColour, type ColourCount, type Rgb } from './background.ts';

/**
 * How far above or below the camera's aim point, in page widths, a tile can still be on screen.
 * The templates see just under 1; every extra bit costs memory on each page in sight.
 */
export const REACH = 1.2;
const OVERVIEW_SCALE = 0.25;
/** Enough pixels across to tell what a page is coloured in. */
const SAMPLE_WIDTH_PX = 144;

/**
 * Screenshot textures. A small copy of every tile is always loaded, so nothing is ever blank; the
 * full-size ones are too big to hold for a tall page, so only those near the camera are.
 */
export class TileStore {
  readonly materials: MeshBasicMaterial[];
  /** Colours down the page's left and right edges. Filled by `loadOverviews`. */
  readonly edgeColours: Rgb[] = [];
  /** What the whole page is coloured in. Filled by `loadOverviews`. */
  readonly pageColours = new Map<number, ColourCount>();
  private readonly overviews: Texture[] = [];
  private readonly sharp = new Map<number, { texture: Texture | null; loaded: Promise<void> }>();
  private isDisposed = false;
  private readonly page: CapturedPage;
  private readonly renderer: WebGLRenderer;
  private readonly onChange: () => void;

  constructor(page: CapturedPage, renderer: WebGLRenderer, onChange: () => void) {
    this.page = page;
    this.renderer = renderer;
    this.onChange = onChange;
    this.materials = page.tiles.map(() => new MeshBasicMaterial({ toneMapped: false }));
  }

  async loadOverviews(): Promise<void> {
    // One at a time: decoding every full-size tile at once would need gigabytes.
    for (const [i, tile] of this.page.tiles.entries()) {
      const bitmap = await loadBitmap(tile.url, {
        resizeWidth: Math.round(tile.widthPx * OVERVIEW_SCALE),
        resizeHeight: Math.max(1, Math.round(tile.heightPx * OVERVIEW_SCALE)),
        resizeQuality: 'high',
      });
      if (this.isDisposed) return bitmap.close();
      this.edgeColours.push(...edgeColoursOf(bitmap));
      countPageColours(bitmap, this.pageColours);
      this.overviews[i] = this.upload(bitmap);
      this.materials[i]!.map = this.overviews[i]!;
    }
  }

  /** Starts loading full-size tiles around these heights, and frees the others. */
  want(aimHeights: readonly number[]): void {
    const wanted = new Set(aimHeights.flatMap((y) => this.tilesNear(y)));
    for (const [i, entry] of this.sharp) {
      if (wanted.has(i)) continue;
      this.sharp.delete(i);
      this.materials[i]!.map = this.overviews[i] ?? null;
      release(entry.texture);
    }
    for (const i of wanted) if (!this.sharp.has(i)) this.loadSharp(i);
  }

  /** Resolves once every tile near `aimHeight` is at full size. Rejects if one cannot load. */
  async ready(aimHeight: number): Promise<void> {
    await Promise.all(this.tilesNear(aimHeight).map((i) => this.sharp.get(i)?.loaded));
  }

  dispose(): void {
    this.isDisposed = true;
    for (const { texture } of this.sharp.values()) release(texture);
    this.sharp.clear();
    this.overviews.forEach(release);
    this.materials.forEach((material) => material.dispose());
  }

  private tilesNear(aimHeight: number): number[] {
    return this.page.tiles.flatMap((tile, i) =>
      isNear(this.page, tile.topPx, tile.heightPx, aimHeight) ? [i] : [],
    );
  }

  private loadSharp(i: number): void {
    const entry: { texture: Texture | null; loaded: Promise<void> } = {
      texture: null,
      loaded: loadBitmap(this.page.tiles[i]!.url).then((bitmap) => {
        // Freed or replaced while it was loading.
        if (this.sharp.get(i) !== entry) return bitmap.close();
        entry.texture = this.upload(bitmap);
        this.materials[i]!.map = entry.texture;
        this.onChange();
      }),
    };
    this.sharp.set(i, entry);
    // Preview carries on with the small copy; forgetting the entry lets a later frame retry.
    entry.loaded.catch(() => {
      if (this.sharp.get(i) === entry) this.sharp.delete(i);
    });
  }

  private upload(bitmap: ImageBitmap): Texture {
    const texture = bitmapTexture(bitmap, this.renderer);
    this.renderer.initTexture(texture);
    return texture;
  }
}

function edgeColoursOf(bitmap: ImageBitmap): Rgb[] {
  const { width, height } = bitmap;
  const pen = new OffscreenCanvas(2, height).getContext('2d')!;
  // One pixel in, because the outermost one can be blended with nothing while scaling down.
  pen.drawImage(bitmap, 1, 0, 1, height, 0, 0, 1, height);
  pen.drawImage(bitmap, width - 2, 0, 1, height, 1, 0, 1, height);
  const { data } = pen.getImageData(0, 0, 2, height);
  return Array.from({ length: height * 2 }, (_, i): Rgb => [
    data[i * 4]!,
    data[i * 4 + 1]!,
    data[i * 4 + 2]!,
  ]);
}

/** Samples single pixels: blending them while scaling down would make colours the page lacks. */
function countPageColours(bitmap: ImageBitmap, counts: Map<number, ColourCount>): void {
  const width = SAMPLE_WIDTH_PX;
  const height = Math.max(1, Math.round((bitmap.height * width) / bitmap.width));
  // Read back often, so kept in memory, where the same picture always gives the same pixels.
  const pen = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })!;
  pen.imageSmoothingEnabled = false;
  pen.drawImage(bitmap, 0, 0, width, height);
  const { data } = pen.getImageData(0, 0, width, height);
  for (let i = 0; i < data.length; i += 4) {
    addColour(counts, [data[i]!, data[i + 1]!, data[i + 2]!], 3);
  }
}

/** Whether a part of the page could be on screen while the camera aims at `aimHeight`. */
export function isNear(
  page: CapturedPage,
  topPx: number,
  heightPx: number,
  aimHeight: number,
): boolean {
  const aimPx = page.heightPx / 2 - aimHeight * page.widthPx;
  const reachPx = REACH * page.widthPx;
  return topPx < aimPx + reachPx && topPx + heightPx > aimPx - reachPx;
}

export async function loadBitmap(url: string, options?: ImageBitmapOptions): Promise<ImageBitmap> {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Could not load the screenshot. Please capture the page again.');
  return createImageBitmap(await response.blob(), {
    // WebGL ignores Texture.flipY for bitmaps, so they are flipped while decoding.
    imageOrientation: 'flipY',
    premultiplyAlpha: 'none',
    ...options,
  });
}

export function bitmapTexture(bitmap: ImageBitmap, renderer: WebGLRenderer): Texture {
  const texture = new Texture(bitmap);
  texture.flipY = false;
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  texture.needsUpdate = true;
  return texture;
}

function release(texture: Texture | null): void {
  texture?.dispose();
  if (texture?.image instanceof ImageBitmap) texture.image.close();
}
