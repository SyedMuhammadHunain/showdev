import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { exportRoutes } from '../../src/server/export/routes.ts';
import type { ApiErrorBody } from '../../src/shared/types.ts';

const { scripts } = JSON.parse(
  readFileSync(new URL('../../package.json', import.meta.url), 'utf8'),
) as { scripts: Record<string, string> };

describe('running on any system', () => {
  it('has no script that only a Unix shell understands', () => {
    // cmd.exe takes "NAME=value command" for the name of a program.
    const unixOnly = Object.entries(scripts).filter(([, line]) => /(^|&& )[A-Z_]+=/.test(line));
    expect(unixOnly).toEqual([]);
  });

  it('says how to install FFmpeg on each system, by the name of the app', async () => {
    const savedPath = process.env.PATH;
    process.env.PATH = '/nonexistent';
    try {
      const response = await exportRoutes.request('/exports', {
        method: 'POST',
        body: JSON.stringify({ widthPx: 1920, heightPx: 1080, fps: 30, frameCount: 3 }),
      });
      const { error } = (await response.json()) as ApiErrorBody;
      expect(error.message).toMatch(/brew install.*apt install.*winget install.*restart show\.dev/);
    } finally {
      process.env.PATH = savedPath;
    }
  });

  it('removes its temporary folder when a process working in it ends', () => {
    const setup = new URL('../setup.ts', import.meta.url).href;
    const script = `await import(${JSON.stringify(setup)}); console.log(process.cwd())`;
    const { stdout, stderr, status } = spawnSync(
      process.execPath,
      ['--input-type=module', '-e', script],
      { encoding: 'utf8' },
    );
    expect(status, stderr).toBe(0);
    expect(() => readFileSync(stdout.trim())).toThrow(/ENOENT/);
  });
});
