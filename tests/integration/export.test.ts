import { spawnSync } from 'node:child_process';
import { readdir, writeFile } from 'node:fs/promises';
import { afterEach, describe, expect, it } from 'vitest';
import { exportRoutes } from '../../src/server/export/routes.ts';
import type { ApiErrorBody } from '../../src/shared/types.ts';

const post = (url: string, body?: BodyInit) => exportRoutes.request(url, { method: 'POST', body });
const start = (frameCount: number) =>
  post('/exports', JSON.stringify({ widthPx: 1920, heightPx: 1080, fps: 30, frameCount }));
const codeOf = async (response: Response) => ((await response.json()) as ApiErrorBody).error.code;

/** A full-range BT.601 JPEG, the same kind a canvas produces. */
const jpeg = spawnSync('ffmpeg', [
  '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=0xC83232:s=1920x1080',
  '-vf', 'scale=out_range=full:out_color_matrix=bt601,format=yuvj420p',
  '-frames:v', '1', '-c:v', 'mjpeg', '-q:v', '2', '-f', 'image2pipe', '-',
]).stdout;

let openId: string | null = null;
afterEach(async () => {
  if (openId) await exportRoutes.request(`/exports/${openId}`, { method: 'DELETE' });
  openId = null;
});
async function open(frameCount: number): Promise<string> {
  const { id } = (await (await start(frameCount)).json()) as { id: string };
  openId = id;
  return id;
}

describe('export', () => {
  it('encodes frames into a 1080p30 H.264 file with faithful colour', async () => {
    const id = await open(45);
    for (let i = 0; i < 45; i += 1) {
      expect((await post(`/exports/${id}/frames/${i}`, new Uint8Array(jpeg))).status).toBe(204);
    }
    const finished = await post(`/exports/${id}/finish`);
    expect(finished.status).toBe(200);

    const file = await exportRoutes.request(`/exports/${id}/file`);
    await writeFile('out.mp4', new Uint8Array(await file.arrayBuffer()));
    const probe = spawnSync('ffprobe', [
      '-loglevel', 'error', '-count_frames', '-show_streams', '-of', 'json', 'out.mp4',
    ]);
    const { streams } = JSON.parse(probe.stdout.toString()) as { streams: unknown[] };
    expect(streams).toHaveLength(1);
    expect(streams[0]).toMatchObject({
      codec_name: 'h264', width: 1920, height: 1080, pix_fmt: 'yuv420p',
      r_frame_rate: '30/1', nb_read_frames: '45', color_space: 'bt709', color_range: 'tv',
    });

    const rgb = spawnSync('ffmpeg', [
      '-loglevel', 'error', '-i', 'out.mp4', '-frames:v', '1',
      '-vf', 'crop=2:2,scale=in_color_matrix=bt709:in_range=limited:flags=accurate_rnd+full_chroma_int,format=gbrp,format=rgb24',
      '-f', 'rawvideo', '-',
    ]).stdout;
    [200, 50, 50].forEach((channel, i) => {
      expect(Math.abs(rgb[i]! - channel)).toBeLessThanOrEqual(4);
    });
  });

  it('rejects frames out of order', async () => {
    const id = await open(3);
    expect(await codeOf(await post(`/exports/${id}/frames/1`, new Uint8Array(jpeg)))).toBe('FRAME_OUT_OF_ORDER');
  });

  it('allows one export at a time', async () => {
    await open(3);
    expect(await codeOf(await start(3))).toBe('EXPORT_BUSY');
  });

  it('leaves no file when finished early or cancelled', async () => {
    const early = await open(3);
    await post(`/exports/${early}/frames/0`, new Uint8Array(jpeg));
    expect(await codeOf(await post(`/exports/${early}/finish`))).toBe('FRAMES_MISSING');
    const cancelled = await open(3);
    await exportRoutes.request(`/exports/${cancelled}`, { method: 'DELETE' });
    const files = await readdir('.demo-cr/exports');
    expect(files.filter((f) => f.startsWith(early) || f.startsWith(cancelled))).toEqual([]);
  });

  it('says how to fix a missing FFmpeg', async () => {
    const savedPath = process.env.PATH;
    process.env.PATH = '/nonexistent';
    try {
      expect(await codeOf(await start(3))).toBe('FFMPEG_MISSING');
    } finally {
      process.env.PATH = savedPath;
    }
  });
});
