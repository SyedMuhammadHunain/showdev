import type {
  ApiErrorBody,
  CapturedPage,
  CaptureProgress,
  FindPagesResponse,
  PageChoice,
} from '../shared/types.ts';

const UNREADABLE = 'The server sent a reply the app cannot read.';

export async function capturePage(url: string): Promise<CapturedPage> {
  const body = await post('/api/capture', url);
  if (!isCapturedPage(body)) throw new Error(UNREADABLE);
  return body;
}

/** The entered page and the pages it links to. */
export async function findPages(url: string): Promise<PageChoice[]> {
  const body = await post('/api/pages', url);
  if (!isFindPagesResponse(body)) throw new Error(UNREADABLE);
  return body.pages;
}

async function post(path: string, url: string): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ url }),
    });
  } catch {
    throw new Error('Could not reach the local server. Check that it is still running.');
  }

  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(
      isApiErrorBody(body) ? body.error.message : `Capture failed (status ${response.status}).`,
    );
  }
  return body;
}

/** What the capture is doing now, or '' when unknown. */
export async function captureMessage(): Promise<string> {
  try {
    const response = await fetch('/api/capture/progress');
    return response.ok ? ((await response.json()) as CaptureProgress).message : '';
  } catch {
    return '';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isApiErrorBody(value: unknown): value is ApiErrorBody {
  return isRecord(value) && isRecord(value.error) && typeof value.error.message === 'string';
}

function isFindPagesResponse(value: unknown): value is FindPagesResponse {
  return (
    isRecord(value) &&
    Array.isArray(value.pages) &&
    value.pages.length > 0 &&
    value.pages.every(
      (page) => isRecord(page) && typeof page.url === 'string' && typeof page.name === 'string',
    )
  );
}

function isCapturedPage(value: unknown): value is CapturedPage {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.sourceUrl === 'string' &&
    typeof value.title === 'string' &&
    typeof value.widthPx === 'number' &&
    typeof value.heightPx === 'number' &&
    Array.isArray(value.tiles) &&
    value.tiles.length > 0 &&
    Array.isArray(value.regions)
  );
}
