import { spawn, type ChildProcessByStdio } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { rmSync } from 'node:fs';
import { mkdir, rename, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { Readable, Writable } from 'node:stream';
import { DATA_DIR } from '../../shared/config.ts';
import { ffmpegArgs } from './ffmpeg-args.ts';

const IDLE_TIMEOUT_MS = 2 * 60 * 1000;
const STDERR_TAIL_CHARS = 4000;

export interface ExportJob {
  id: string;
  frameCount: number;
  receivedFrames: number;
  writing: boolean;
  finishing: boolean;
  discarded: boolean;
  child: ChildProcessByStdio<Writable, null, Readable>;
  /** Resolves with the exit code, or null if ffmpeg was killed. */
  exited: Promise<number | null>;
  idleTimer: NodeJS.Timeout;
}

const exportsDir = resolve(DATA_DIR, 'exports');

export const finalPath = (id: string): string => join(exportsDir, `${id}.mp4`);
const partialPath = (id: string): string => join(exportsDir, `${id}.partial.mp4`);

let current: ExportJob | null = null;
// Separate from `current` so two simultaneous starts cannot both pass the busy check.
let starting = false;

export const isBusy = (): boolean => starting || current !== null;

export const findJob = (id: string): ExportJob | null => (current?.id === id ? current : null);

/** Throws the spawn error (code ENOENT when ffmpeg is not installed). */
export async function startJob(fps: number, frameCount: number): Promise<ExportJob> {
  starting = true;
  try {
    await mkdir(exportsDir, { recursive: true });
    const id = randomUUID();
    const child = spawn('ffmpeg', ffmpegArgs(fps, frameCount, partialPath(id)), {
      stdio: ['pipe', 'ignore', 'pipe'],
    });

    let stderrTail = '';
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk: string) => {
      stderrTail = (stderrTail + chunk).slice(-STDERR_TAIL_CHARS);
    });
    // Without a listener, an EPIPE from a dead ffmpeg would crash the server.
    child.stdin.on('error', () => {});
    const exited = new Promise<number | null>((done) => child.once('close', done));

    await once(child, 'spawn');
    child.on('error', (error) => console.error(error));

    const job: ExportJob = {
      id,
      frameCount,
      receivedFrames: 0,
      writing: false,
      finishing: false,
      discarded: false,
      child,
      exited,
      idleTimer: setTimeout(() => void discardJob(job), IDLE_TIMEOUT_MS),
    };
    current = job;

    void exited.then((code) => {
      if (code !== 0 && !job.discarded) console.error(`ffmpeg failed (${code}): ${stderrTail}`);
      // finishJob reports its own outcome; only an early death is cleaned up here.
      const completed = code === 0 && job.receivedFrames === job.frameCount;
      if (!job.finishing && !completed) void discardJob(job);
    });

    return job;
  } finally {
    starting = false;
  }
}

/** Resolves once ffmpeg has accepted the frame, which is what slows the sender down. */
export async function writeFrame(job: ExportJob, jpeg: Uint8Array): Promise<void> {
  job.writing = true;
  job.idleTimer.refresh();
  try {
    await new Promise<void>((done, fail) => {
      job.child.stdin.write(jpeg, (error) => (error ? fail(error) : done()));
    });
    job.receivedFrames += 1;
  } finally {
    job.writing = false;
  }
}

/** Returns false, leaving no file behind, if ffmpeg did not produce the video. */
export async function finishJob(job: ExportJob): Promise<boolean> {
  job.finishing = true;
  job.idleTimer.refresh();
  job.child.stdin.end();
  const code = await job.exited;
  if (code !== 0 || job.discarded) {
    await discardJob(job);
    return false;
  }
  clearTimeout(job.idleTimer);
  try {
    await rename(partialPath(job.id), finalPath(job.id));
  } catch (error) {
    await discardJob(job);
    throw error;
  }
  current = null;
  return true;
}

export async function discardJob(job: ExportJob): Promise<void> {
  if (job.discarded) return;
  job.discarded = true;
  clearTimeout(job.idleTimer);
  job.child.kill('SIGKILL');
  if (current === job) current = null;
  await job.exited;
  await rm(partialPath(job.id), { force: true });
}

// Synchronous because 'exit' handlers cannot wait for anything.
function killOnShutdown(): void {
  if (!current) return;
  current.child.kill('SIGKILL');
  rmSync(partialPath(current.id), { force: true });
}

process.on('exit', killOnShutdown);
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
  // Signals skip 'exit' handlers. Re-raise afterwards so the default shutdown still happens.
  process.once(signal, () => {
    killOnShutdown();
    if (process.listenerCount(signal) === 0) process.kill(process.pid, signal);
  });
}
