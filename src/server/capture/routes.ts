import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { Hono, type Context } from 'hono';
import { DATA_DIR, LOOP_FRAMES } from '../../shared/config.ts';
import type { ApiErrorBody, CaptureProgress, FindPagesResponse } from '../../shared/types.ts';
import { capturePage } from './capture-page.ts';
import { CaptureError } from './errors.ts';
import { findPages } from './find-pages.ts';
import { parseSiteUrl } from './parse-url.ts';
import { captureProgress } from './progress.ts';

const ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const TILE_PATTERN = /^tile-\d{1,2}\.png$/;
const REGION_PATTERN = /^region-\d$/;
const FRAME_PATTERN = /^(\d{1,3})\.jpg$/;

export const captureRoutes = new Hono();

captureRoutes.post('/capture', (context) =>
  withSiteUrl(context, async (url) => {
    const id = randomUUID();
    const directory = captureDirectory(id);
    try {
      await mkdir(directory, { recursive: true });
      return context.json(await capturePage(url, id, directory), 200);
    } catch (error) {
      await rm(directory, { recursive: true, force: true });
      throw error;
    }
  }),
);

captureRoutes.post('/pages', (context) =>
  withSiteUrl(context, async (url) => {
    const found: FindPagesResponse = { pages: await findPages(url) };
    return context.json(found, 200);
  }),
);

/** Reads the link from the request, and turns any failure into a message for the user. */
async function withSiteUrl(
  context: Context,
  answer: (url: string) => Promise<Response>,
): Promise<Response> {
  try {
    const body: unknown = await context.req.json().catch(() => null);
    if (typeof body !== 'object' || body === null || !('url' in body)) throw missingUrl();
    if (typeof body.url !== 'string' || body.url.trim() === '') throw missingUrl();
    return await answer(parseSiteUrl(body.url));
  } catch (error) {
    const known =
      error instanceof CaptureError
        ? error
        : new CaptureError(
            'CAPTURE_FAILED',
            'The page could not be captured. Please try again.',
            error,
          );
    if (known.status >= 500) console.error(known);
    const failure: ApiErrorBody = { error: { code: known.code, message: known.message } };
    return context.json(failure, known.status);
  }
}

captureRoutes.get('/capture/progress', (context) => {
  const progress: CaptureProgress = { message: captureProgress.get() };
  return context.json(progress);
});

captureRoutes.get('/captures/:id/:file', (context) => {
  const { id, file } = context.req.param();
  const isValid = ID_PATTERN.test(id) && TILE_PATTERN.test(file);
  return sendImage(context, isValid ? path.join(captureDirectory(id), file) : null, 'image/png');
});

captureRoutes.get('/captures/:id/:region/:frame', (context) => {
  const { id, region, frame } = context.req.param();
  const number = Number(FRAME_PATTERN.exec(frame)?.[1] ?? LOOP_FRAMES);
  const isValid = ID_PATTERN.test(id) && REGION_PATTERN.test(region) && number < LOOP_FRAMES;
  const file = isValid ? path.join(captureDirectory(id), region, `${number}.jpg`) : null;
  return sendImage(context, file, 'image/jpeg');
});

async function sendImage(context: Context, file: string | null, type: string): Promise<Response> {
  if (file) {
    try {
      return context.body(await readFile(file), 200, {
        'content-type': type,
        // Every capture has its own id, so its images never change.
        'cache-control': 'private, max-age=31536000, immutable',
      });
    } catch (error) {
      if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error;
    }
  }
  const failure: ApiErrorBody = { error: { code: 'NOT_FOUND', message: 'Image not found.' } };
  return context.json(failure, 404);
}

function captureDirectory(id: string): string {
  return path.resolve(DATA_DIR, 'captures', id);
}

function missingUrl(): CaptureError {
  return new CaptureError('INVALID_URL', 'Please enter a website link.');
}
