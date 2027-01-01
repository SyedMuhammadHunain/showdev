import { VIDEO_FPS, VIDEO_HEIGHT_PX, VIDEO_WIDTH_PX } from '../../shared/config.ts';
import { cardSeconds, type VideoCards } from '../../shared/timeline/cards.ts';
import { frameCount, type ScenePage } from '../../shared/timeline/index.ts';
import type {
  ApiErrorBody,
  FinishExportResponse,
  Shot,
  StartExportRequest,
  StartExportResponse,
} from '../../shared/types.ts';
import type { ShowcaseHandle } from '../scene/handle.ts';

const JPEG_QUALITY = 0.95;

async function request(url: string, init: RequestInit): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch {
    throw new Error('Could not reach demo-cr. Check that it is still running, then try again.');
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as ApiErrorBody | null;
    throw new Error(body?.error?.message ?? 'The export failed. Please try again.');
  }
  return response;
}

// toDataURL rather than toBlob: toBlob encodes in idle time, which browsers throttle heavily
// in background tabs.
function snapshot(canvas: HTMLCanvasElement): Blob {
  const dataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
  const binary = atob(dataUrl.slice(dataUrl.indexOf(',') + 1));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: 'image/jpeg' });
}

export async function exportVideo(options: {
  handle: ShowcaseHandle;
  shots: readonly Shot[];
  pages: readonly ScenePage[];
  cards: VideoCards;
  onProgress: (fraction: number) => void;
}): Promise<{ downloadUrl: string }> {
  const { handle, shots, pages, cards, onProgress } = options;
  const total = frameCount(shots, pages, VIDEO_FPS) + cardSeconds(cards) * VIDEO_FPS;
  const startBody: StartExportRequest = {
    widthPx: VIDEO_WIDTH_PX,
    heightPx: VIDEO_HEIGHT_PX,
    fps: VIDEO_FPS,
    frameCount: total,
  };
  const started = await request('/api/exports', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(startBody),
  });
  const { id } = (await started.json()) as StartExportResponse;
  const exportUrl = `/api/exports/${id}`;

  // A closed or reloaded tab would otherwise block new exports until the server times out.
  const cancelOnLeave = () => void fetch(exportUrl, { method: 'DELETE', keepalive: true });
  window.addEventListener('pagehide', cancelOnLeave);

  let upload: Promise<void> = Promise.resolve();
  try {
    for (let i = 0; i < total; i += 1) {
      await handle.prepare(i / VIDEO_FPS);
      handle.renderAt(i / VIDEO_FPS);
      const jpeg = snapshot(handle.canvas);
      // The next frame is prepared while this one uploads; only one upload runs at a time.
      await upload;
      upload = request(`${exportUrl}/frames/${i}`, {
        method: 'POST',
        headers: { 'Content-Type': 'image/jpeg' },
        body: jpeg,
      }).then(() => onProgress((i + 1) / (total + 1)));
      // Keeps a render error from also reporting this upload as an unhandled rejection.
      upload.catch(() => {});
    }
    await upload;
    const finished = await request(`${exportUrl}/finish`, { method: 'POST' });
    const { downloadUrl } = (await finished.json()) as FinishExportResponse;
    onProgress(1);
    return { downloadUrl };
  } catch (error) {
    await upload.catch(() => {});
    await fetch(exportUrl, { method: 'DELETE' }).catch(() => {});
    throw error;
  } finally {
    window.removeEventListener('pagehide', cancelOnLeave);
  }
}
