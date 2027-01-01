import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { VIDEO_FPS, VIDEO_HEIGHT_PX, VIDEO_WIDTH_PX } from '../../shared/config.ts';
import type {
  ApiErrorBody,
  FinishExportResponse,
  StartExportResponse,
} from '../../shared/types.ts';
import {
  discardJob,
  finalPath,
  findJob,
  finishJob,
  isBusy,
  startJob,
  writeFrame,
} from './job.ts';

const MAX_FRAME_BYTES = 10 * 1024 * 1024;
const MAX_FRAME_COUNT = 18000;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

type ErrorStatus = 400 | 404 | 409 | 413 | 500;

function fail(context: Context, status: ErrorStatus, code: string, message: string) {
  const body: ApiErrorBody = { error: { code, message } };
  return context.json(body, status);
}

const notFound = (context: Context) =>
  fail(
    context,
    404,
    'EXPORT_NOT_FOUND',
    'This export is no longer running. Please start the export again.',
  );

const encodingFailed = (context: Context) =>
  fail(
    context,
    500,
    'EXPORT_FAILED',
    'The video could not be created. Check that there is free disk space, then try again.',
  );

function jobFor(context: Context) {
  const id = context.req.param('id') ?? '';
  return UUID_PATTERN.test(id) ? findJob(id) : null;
}

function isValidStart(body: unknown): body is { frameCount: number } {
  if (typeof body !== 'object' || body === null) return false;
  const { widthPx, heightPx, fps, frameCount } = body as Record<string, unknown>;
  return (
    widthPx === VIDEO_WIDTH_PX &&
    heightPx === VIDEO_HEIGHT_PX &&
    fps === VIDEO_FPS &&
    typeof frameCount === 'number' &&
    Number.isInteger(frameCount) &&
    frameCount >= 1 &&
    frameCount <= MAX_FRAME_COUNT
  );
}

const isJpeg = (bytes: Uint8Array): boolean =>
  bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;

export const exportRoutes = new Hono();

exportRoutes.post('/exports', async (context) => {
  const body: unknown = await context.req.json().catch(() => null);
  if (!isValidStart(body)) {
    return fail(
      context,
      400,
      'INVALID_REQUEST',
      'This video cannot be exported. It must be 1920x1080 at 30 frames per second and at most 10 minutes long.',
    );
  }
  if (isBusy()) {
    return fail(
      context,
      409,
      'EXPORT_BUSY',
      'Another export is already running. Wait for it to finish, or try again in two minutes.',
    );
  }
  try {
    const job = await startJob(VIDEO_FPS, body.frameCount);
    const response: StartExportResponse = { id: job.id };
    return context.json(response, 201);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    return fail(
      context,
      500,
      'FFMPEG_MISSING',
      'FFmpeg is needed to create videos but was not found. Install it (macOS: "brew install ffmpeg", Ubuntu: "sudo apt install ffmpeg", Windows: "winget install Gyan.FFmpeg"), then restart show.dev.',
    );
  }
});

exportRoutes.post(
  '/exports/:id/frames/:index',
  bodyLimit({
    maxSize: MAX_FRAME_BYTES,
    onError: (context) =>
      fail(context, 413, 'FRAME_TOO_LARGE', 'A video frame was too large to process.'),
  }),
  async (context) => {
    const jpeg = new Uint8Array(await context.req.arrayBuffer());
    // Looked up after reading the body, so the order check below cannot go stale.
    const job = jobFor(context);
    if (!job) return notFound(context);
    if (!isJpeg(jpeg)) {
      return fail(context, 400, 'INVALID_FRAME', 'A video frame was damaged. Please try again.');
    }
    const index = context.req.param('index');
    const isNext =
      index === String(job.receivedFrames) &&
      job.receivedFrames < job.frameCount &&
      !job.writing &&
      !job.finishing;
    if (!isNext) {
      return fail(
        context,
        409,
        'FRAME_OUT_OF_ORDER',
        'Video frames arrived in the wrong order. Please start the export again.',
      );
    }
    try {
      await writeFrame(job, jpeg);
    } catch (error) {
      console.error(error);
      await discardJob(job);
      return encodingFailed(context);
    }
    return context.body(null, 204);
  },
);

exportRoutes.post('/exports/:id/finish', async (context) => {
  const job = jobFor(context);
  if (!job) return notFound(context);
  if (job.writing || job.finishing || job.receivedFrames !== job.frameCount) {
    await discardJob(job);
    return fail(
      context,
      409,
      'FRAMES_MISSING',
      'Some video frames are missing. Please start the export again.',
    );
  }
  if (!(await finishJob(job))) return encodingFailed(context);
  const response: FinishExportResponse = { downloadUrl: `/api/exports/${job.id}/file` };
  return context.json(response);
});

exportRoutes.delete('/exports/:id', async (context) => {
  const job = jobFor(context);
  if (!job) return notFound(context);
  await discardJob(job);
  return context.body(null, 204);
});

exportRoutes.get('/exports/:id/file', async (context) => {
  const id = context.req.param('id');
  const info = UUID_PATTERN.test(id) ? await stat(finalPath(id)).catch(() => null) : null;
  if (!info) {
    return fail(context, 404, 'VIDEO_NOT_FOUND', 'This video was not found. Please export it again.');
  }
  return context.body(Readable.toWeb(createReadStream(finalPath(id))) as ReadableStream, 200, {
    'Content-Type': 'video/mp4',
    'Content-Length': String(info.size),
    'Content-Disposition': 'attachment; filename="show.dev.mp4"',
  });
});
