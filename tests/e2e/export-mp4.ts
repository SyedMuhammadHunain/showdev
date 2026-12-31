import { expect, type Page } from '@playwright/test';

/** Exports the current sequence and returns the video. */
export async function exportMp4(page: Page): Promise<Buffer> {
  const link = page.getByRole('link', { name: /Download/ });
  // Tests run side by side, but the server makes one video at a time.
  await expect(async () => {
    await page.getByRole('button', { name: 'Export MP4' }).click();
    await expect(page.getByLabel('Export progress')).toBeVisible({ timeout: 1_000 });
    await expect(link.or(page.getByText('Export failed'))).toBeVisible({ timeout: 90_000 });
    await expect(page.getByText('Another export is already running')).toBeHidden();
  }).toPass({ timeout: 150_000, intervals: [1_000] });
  await expect(link).toBeVisible();
  const response = await page.request.get((await link.getAttribute('href'))!);
  return response.body();
}
