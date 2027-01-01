import { useEffect, useLayoutEffect, useRef } from 'react';
import type { CapturedPage, Shot } from '../../shared/types.ts';
import { pickBackground, type Background, type ColourCount, type Rgb } from './background.ts';
import type { ShowcaseHandle } from './handle.ts';
import { loadPage, type LoadedPage } from './loaded-page.ts';
import { createShowcaseRig, type ShowcaseRig, type ShownPage } from './showcase-rig.tsx';

interface ShowcaseCanvasProps {
  pages: readonly CapturedPage[];
  shots: readonly Shot[];
  background: Background;
  /**
   * Called when the pages change, before `onReady`, with the background they stand out from.
   * Returns the one to show.
   */
  onBackgroundPicked: (
    background: Background,
    edgeColours: readonly Rgb[],
    pageColours: readonly ColourCount[],
  ) => Background;
  onReady: (handle: ShowcaseHandle | null) => void;
  onError: (message: string) => void;
}

export function ShowcaseCanvas({
  pages,
  shots,
  background,
  onBackgroundPicked,
  onReady,
  onError,
}: ShowcaseCanvasProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const rigRef = useRef<ShowcaseRig | null>(null);
  /** Kept between page changes, so that adding a page does not load the others again. */
  const loadedRef = useRef(new Map<string, LoadedPage>());
  // Held in refs so that new callback identities never restart loading.
  const callbacksRef = useRef({ onBackgroundPicked, onReady, onError });
  const sequenceRef = useRef({ pages, shots });

  useLayoutEffect(() => {
    callbacksRef.current = { onBackgroundPicked, onReady, onError };
  });

  useLayoutEffect(() => {
    sequenceRef.current = { pages, shots };
    rigRef.current?.setSequence(pages, shots);
  }, [pages, shots]);

  // Must stay above the page effect: effects run in order and that one needs the rig.
  useEffect(() => {
    const loaded = loadedRef.current;
    try {
      const { pages, shots } = sequenceRef.current;
      rigRef.current = createShowcaseRig(hostRef.current!, pages, shots);
    } catch (error) {
      callbacksRef.current.onError(error instanceof Error ? error.message : String(error));
    }
    return () => {
      rigRef.current?.dispose();
      rigRef.current = null;
      // Their textures belong to the renderer that has just gone.
      loaded.forEach((page) => page.dispose());
      loaded.clear();
    };
  }, []);

  useEffect(() => {
    rigRef.current?.setBackground(background);
  }, [background]);

  useEffect(() => {
    const rig = rigRef.current;
    if (!rig) return;
    const loaded = loadedRef.current;
    let cancelled = false;

    const removed = [...loaded].filter(([id]) => !pages.some((page) => page.id === id));
    if (removed.length > 0) {
      // Taken off screen before their textures are freed.
      rig.show(pages.flatMap((page) => loaded.get(page.id)?.shown ?? []));
      for (const [id, page] of removed) {
        loaded.delete(id);
        page.dispose();
      }
    }

    async function loadAll(): Promise<void> {
      const shown: ShownPage[] = [];
      const edgeColours = [];
      const pageColours: ColourCount[] = [];
      // One page at a time: decoding several at once would need gigabytes.
      for (const page of pages) {
        const entry = loaded.get(page.id) ?? loadPage(page, rig!);
        loaded.set(page.id, entry);
        try {
          shown.push(await entry.ready);
        } catch (error) {
          // Forgotten, so that the next change of pages tries again.
          loaded.delete(page.id);
          entry.dispose();
          throw error;
        }
        if (cancelled) return;
        edgeColours.push(...entry.edgeColours);
        pageColours.push(...entry.pageColours.values());
      }
      // Set here too, so the pages are never drawn on the wrong one first.
      const picked = pickBackground(edgeColours);
      rig!.setBackground(
        callbacksRef.current.onBackgroundPicked(picked, edgeColours, pageColours),
      );
      rig!.show(shown);
      callbacksRef.current.onReady({
        canvas: rig!.canvas,
        prepare: rig!.prepare,
        renderAt: rig!.renderAt,
      });
    }
    loadAll().catch((error: unknown) => {
      if (cancelled) return;
      callbacksRef.current.onError(error instanceof Error ? error.message : String(error));
    });

    return () => {
      cancelled = true;
      callbacksRef.current.onReady(null);
    };
  }, [pages]);

  return <div ref={hostRef} style={{ width: '100%' }} />;
}
