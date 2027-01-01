import { mkdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, type Page } from '@playwright/test';
import { openGroup } from './panel-steps.ts';

const TURN = path.join(tmpdir(), 'demo-cr-e2e-export');
/** A turn this old was left behind by a run that was stopped. */
const STALE_MS = 180_000;

/**
 * Tests run side by side, but the server makes one video at a time. Taking turns keeps the refusal
 * of a second one out of the browser console, which a test checks for errors.
 */
export async function inTurn<T>(work: () => Promise<T>): Promise<T> {
  await expect(async () => {
    const held = await stat(TURN).catch(() => null);
    if (held && Date.now() - held.mtimeMs > STALE_MS) await rm(TURN, { recursive: true, force: true });
    await mkdir(TURN);
  }).toPass({ timeout: 150_000, intervals: [500] });
  try {
    return await work();
  } finally {
    await rm(TURN, { recursive: true, force: true });
  }
}

/** Exports the current sequence and returns the video. */
export async function exportMp4(page: Page): Promise<Buffer> {
  return inTurn(async () => {
    const link = page.getByRole('link', { name: /Download/ });
    // Something other than a test may still be exporting.
    await expect(async () => {
      await openGroup(page, 'Export');
      await page.getByRole('button', { name: 'Export MP4' }).click();
      await expect(page.getByLabel('Export progress')).toBeVisible({ timeout: 1_000 });
      await expect(link.or(page.getByText('Export failed'))).toBeVisible({ timeout: 90_000 });
      await expect(page.getByText('Another export is already running')).toBeHidden();
    }).toPass({ timeout: 150_000, intervals: [1_000] });
    await expect(link).toBeVisible();
    const response = await page.request.get((await link.getAttribute('href'))!);
    return response.body();
  });
}
