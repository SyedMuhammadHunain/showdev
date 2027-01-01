import type { CapturedPage } from '../../shared/types.ts';
import type { ColourCount, Rgb } from './background.ts';
import { buildPageModel, type PageModel } from './page-model.ts';
import { RegionStore } from './region-store.ts';
import type { ShowcaseRig, ShownPage } from './showcase-rig.tsx';
import { TileStore } from './tile-store.ts';

/** One page's place in GPU memory, from the start of loading until it is disposed. */
export interface LoadedPage {
  /** Resolves when the page can be drawn. */
  ready: Promise<ShownPage>;
  /** Set once `ready` has resolved. */
  shown?: ShownPage;
  edgeColours: readonly Rgb[];
  pageColours: ReadonlyMap<number, ColourCount>;
  dispose(): void;
}

export function loadPage(page: CapturedPage, rig: ShowcaseRig): LoadedPage {
  const tiles = new TileStore(page, rig.renderer, () => rig.redraw());
  const regions = new RegionStore(page, rig.renderer, () => rig.redraw());
  let model: PageModel | null = null;
  let isDisposed = false;
  const loaded: LoadedPage = {
    edgeColours: tiles.edgeColours,
    pageColours: tiles.pageColours,
    ready: tiles.loadOverviews().then(() => {
      model = buildPageModel(page, tiles.materials);
      if (isDisposed) model.dispose();
      loaded.shown = { model, tiles, regions };
      return loaded.shown;
    }),
    dispose() {
      isDisposed = true;
      model?.dispose();
      tiles.dispose();
      regions.dispose();
    },
  };
  // Disposed while loading, its failure has nobody to tell.
  loaded.ready.catch(() => {});
  return loaded;
}
