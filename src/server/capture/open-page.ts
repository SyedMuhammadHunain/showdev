import { errors, type Page } from 'playwright';
import { CaptureError } from './errors.ts';
import { openWithRetry } from './open-with-retry.ts';
import { captureProgress } from './progress.ts';

const LOAD_TIMEOUT_MS = 10_000;
const IDLE_TIMEOUT_MS = 3_000;

/** A normal visit to `url`, waiting for it to load. Throws with a message for the user. */
export async function openPage(page: Page, url: string): Promise<void> {
  let response;
  try {
    response = await openWithRetry(
      (timeout) => page.goto(url, { waitUntil: 'domcontentloaded', timeout }),
      () => captureProgress.set('Could not connect. Trying again'),
    );
  } catch (error) {
    if (error instanceof CaptureError) throw error;
    if (error instanceof errors.TimeoutError) throw tooSlow(error);
    if (error instanceof Error && error.message.includes('Download is starting')) {
      throw notAPage('That link downloads a file instead of showing a web page.', error);
    }
    throw new CaptureError(
      'UNREACHABLE',
      'The website could not be reached. Check the link and that the site is running.',
      error,
    );
  }

  if (response) {
    if (response.status() >= 400) {
      throw notAPage(`The website answered with an error (${response.status()}). Check the link.`);
    }
    const type = response.headers()['content-type'];
    if (type && !/text\/html|application\/xhtml\+xml/i.test(type)) {
      throw notAPage('That link is a file, not a web page.');
    }
  }

  // Some sites never stop loading (ads, live data), so neither wait is allowed to fail.
  await page.waitForLoadState('load', { timeout: LOAD_TIMEOUT_MS }).catch(() => {});
  await page.waitForLoadState('networkidle', { timeout: IDLE_TIMEOUT_MS }).catch(() => {});
}

export function tooSlow(cause: unknown): CaptureError {
  return new CaptureError(
    'TIMEOUT',
    'The website took too long to respond. Please try again.',
    cause,
  );
}

function notAPage(message: string, cause?: unknown): CaptureError {
  return new CaptureError('NOT_A_PAGE', message, cause);
}
