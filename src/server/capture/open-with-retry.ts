import { setTimeout as sleep } from 'node:timers/promises';
import { errors } from 'playwright';
import { CaptureError } from './errors.ts';

const FIRST_TIMEOUT_MS = 30_000;
const RETRY_FOR_MS = 20_000;
const RETRY_PAUSE_MS = 2_000;
/** Later attempts end here, so that a site which is gone is reported within 30 seconds. */
const LAST_ATTEMPT_ENDS_MS = 27_000;

const COULD_NOT = 'The website could not be reached';

/** What Chrome's network errors mean, and which of them can pass by themselves. */
const failures = [
  {
    codes: /ERR_NAME_|ERR_DNS_/,
    canPass: true,
    message: 'Could not find this website. Check the spelling, or your internet connection (DNS).',
  },
  {
    codes: /ERR_INTERNET_DISCONNECTED|ERR_NETWORK_CHANGED|ERR_ADDRESS_UNREACHABLE/,
    canPass: true,
    message: `${COULD_NOT}: there is no connection. Check your network, then try again.`,
  },
  {
    codes: /ERR_CONNECTION_(RESET|CLOSED|ABORTED|TIMED_OUT)|ERR_EMPTY_RESPONSE/,
    canPass: true,
    message: `${COULD_NOT}: the connection was cut off. Please try again.`,
  },
  {
    codes: /ERR_CONNECTION_REFUSED/,
    canPass: false,
    message: `${COULD_NOT}: the connection was refused. Check that the site is running.`,
  },
  {
    codes: /ERR_CERT_/,
    canPass: false,
    message: `${COULD_NOT} safely: its security certificate is not valid.`,
  },
  {
    codes: /ERR_SSL_/,
    canPass: false,
    message: `${COULD_NOT}: a secure connection could not be set up.`,
  },
  {
    codes: /net::ERR_(?!ABORTED)/,
    canPass: false,
    message: `${COULD_NOT}. Check the link and that the site is running.`,
  },
];

interface Clock {
  now(): number;
  sleep(ms: number): Promise<unknown>;
}

/**
 * Runs `attempt` again while the network fails in a way that can pass. Network failures become
 * messages for the user; anything else, such as a slow site, is left to the caller.
 */
export async function openWithRetry<T>(
  attempt: (timeoutMs: number) => Promise<T>,
  onRetry: () => void,
  clock: Clock = { now: Date.now, sleep },
): Promise<T> {
  const startedAt = clock.now();
  let lost: CaptureError | null = null;
  for (;;) {
    const timeoutMs = lost ? startedAt + LAST_ATTEMPT_ENDS_MS - clock.now() : FIRST_TIMEOUT_MS;
    try {
      return await attempt(timeoutMs);
    } catch (error) {
      // The network was the trouble; a retry running out of time says nothing new.
      if (lost && error instanceof errors.TimeoutError) throw lost;
      const text = error instanceof Error ? error.message : '';
      const failure = failures.find(({ codes }) => codes.test(text));
      if (!failure) throw error;
      lost = new CaptureError('UNREACHABLE', failure.message, error);
      if (!failure.canPass || clock.now() - startedAt >= RETRY_FOR_MS) throw lost;
      onRetry();
      await clock.sleep(RETRY_PAUSE_MS);
    }
  }
}
