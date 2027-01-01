import { existsSync } from 'node:fs';
import { chromium, type Browser } from 'playwright';
import { CaptureError } from './errors.ts';

/**
 * On Linux, headless Chrome draws in software unless told otherwise, which makes recording a 3D
 * scene several times slower. Without a graphics card these flags would lose WebGL altogether.
 */
export const GPU_ARGS =
  process.platform === 'linux' && existsSync('/dev/dri/renderD128')
    ? ['--use-angle=gl', '--enable-gpu', '--ignore-gpu-blocklist']
    : [];

/** Prefers the installed Chrome so most users need no extra download. */
export async function launchBrowser(): Promise<Browser> {
  try {
    return await chromium.launch({ headless: true, channel: 'chrome', args: GPU_ARGS });
  } catch (chromeError) {
    try {
      return await chromium.launch({ headless: true, args: GPU_ARGS });
    } catch (chromiumError) {
      throw new CaptureError(
        'BROWSER_MISSING',
        'No browser could be started. Install Google Chrome, or run "pnpm exec playwright install chromium".',
        [chromeError, chromiumError],
      );
    }
  }
}
