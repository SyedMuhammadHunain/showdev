import { useEffect, useLayoutEffect, useRef } from 'react';
import type { CapturedPage, Shot } from '../../shared/types.ts';
import { pickBackground, type Background } from './background.ts';
import type { ShowcaseHandle } from './handle.ts';
import { buildPageModel, type PageModel } from './page-model.ts';
import { RegionStore } from './region-store.ts';
import { createShowcaseRig, type ShowcaseRig } from './showcase-rig.tsx';
import { TileStore } from './tile-store.ts';

interface ShowcaseCanvasProps {
  page: CapturedPage;
  shots: readonly Shot[];
  background: Background;
  /** Called once per page, before `onReady`, with the background it stands out from. */
  onBackgroundPicked: (background: Background) => void;
  onReady: (handle: ShowcaseHandle | null) => void;
  onError: (message: string) => void;
}

export function ShowcaseCanvas({
  page,
  shots,
  background,
  onBackgroundPicked,
  onReady,
  onError,
}: ShowcaseCanvasProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const rigRef = useRef<ShowcaseRig | null>(null);
  // Held in refs so that new callback identities never restart loading.
  const callbacksRef = useRef({ onBackgroundPicked, onReady, onError });
  const shotsRef = useRef(shots);

  useLayoutEffect(() => {
    callbacksRef.current = { onBackgroundPicked, onReady, onError };
  });

  useLayoutEffect(() => {
    shotsRef.current = shots;
    rigRef.current?.setShots(shots);
  }, [shots]);

  // Must stay above the page effect: effects run in order and that one needs the rig.
  useEffect(() => {
    try {
      rigRef.current = createShowcaseRig(hostRef.current!, shotsRef.current);
    } catch (error) {
      callbacksRef.current.onError(error instanceof Error ? error.message : String(error));
    }
    return () => {
      rigRef.current?.dispose();
      rigRef.current = null;
    };
  }, []);

  useEffect(() => {
    rigRef.current?.setBackground(background);
  }, [background]);

  useEffect(() => {
    const rig = rigRef.current;
    if (!rig) return;
    let cancelled = false;
    let model: PageModel | null = null;

    const tiles = new TileStore(page, rig.renderer, () => rig.redraw());
    const regions = new RegionStore(page, rig.renderer, () => rig.redraw());
    tiles
      .loadOverviews()
      .then(() => {
        if (cancelled) return;
        model = buildPageModel(page, tiles.materials);
        const picked = pickBackground(tiles.edgeColours);
        // Set here too, so the page is never drawn on the wrong one first.
        rig.setBackground(picked);
        callbacksRef.current.onBackgroundPicked(picked);
        rig.show({ model, tiles, regions });
        callbacksRef.current.onReady({
          canvas: rig.canvas,
          prepare: rig.prepare,
          renderAt: rig.renderAt,
        });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        callbacksRef.current.onError(error instanceof Error ? error.message : String(error));
      });

    return () => {
      cancelled = true;
      callbacksRef.current.onReady(null);
      rig.show(null);
      model?.dispose();
      tiles.dispose();
      regions.dispose();
    };
  }, [page]);

  return <div ref={hostRef} style={{ width: '100%' }} />;
}
