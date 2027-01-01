import { errors } from 'playwright';
import { describe, expect, it } from 'vitest';
import { openWithRetry } from './open-with-retry.ts';

/** A clock that only moves when something waits on it. */
function fakeClock() {
  let time = 0;
  return {
    now: () => time,
    sleep: async (ms: number) => {
      time += ms;
    },
  };
}

const netError = (code: string) => new Error(`page.goto: net::${code} at https://x.test/`);

/** Fails with `failures` in turn, then opens. Each attempt takes `tookMs`. */
function site(failures: Error[], tookMs = 100) {
  const clock = fakeClock();
  /** When each attempt would give up at the latest. */
  const limits: number[] = [];
  let retries = 0;
  const open = () =>
    openWithRetry(
      async (timeoutMs) => {
        limits.push(clock.now() + timeoutMs);
        await clock.sleep(tookMs);
        const failure = failures.shift();
        if (failure) throw failure;
        return 'opened';
      },
      () => (retries += 1),
      clock,
    );
  return { open, clock, limits, retries: () => retries };
}

describe('openWithRetry', () => {
  it('opens a site whose name fails twice and then resolves', async () => {
    const flaky = site([netError('ERR_NAME_NOT_RESOLVED'), netError('ERR_NAME_NOT_RESOLVED')]);
    await expect(flaky.open()).resolves.toBe('opened');
    expect(flaky.retries()).toBe(2);
  });

  it.each([
    'ERR_CONNECTION_RESET',
    'ERR_CONNECTION_CLOSED',
    'ERR_EMPTY_RESPONSE',
    'ERR_NETWORK_CHANGED',
    'ERR_INTERNET_DISCONNECTED',
  ])('tries again after %s', async (code) => {
    await expect(site([netError(code)]).open()).resolves.toBe('opened');
  });

  it.each([100, 5_000, 12_000])(
    'gives the DNS message within 30s when each lookup takes %ims',
    async (tookMs) => {
      const gone = site(
        Array.from({ length: 999 }, () => netError('ERR_NAME_NOT_RESOLVED')),
        tookMs,
      );
      await expect(gone.open()).rejects.toThrow(
        'Could not find this website. Check the spelling, or your internet connection (DNS).',
      );
      expect(gone.clock.now()).toBeGreaterThanOrEqual(20_000);
      expect(gone.clock.now()).toBeLessThan(30_000);
      // No later attempt may run on past the promised time.
      expect(Math.max(...gone.limits.slice(1))).toBeLessThan(30_000);
    },
  );

  it('keeps the network message when a later attempt times out', async () => {
    const hanging = site([netError('ERR_NAME_NOT_RESOLVED'), new errors.TimeoutError('slow')]);
    await expect(hanging.open()).rejects.toThrow('Could not find this website');
  });

  it.each([
    ['ERR_CONNECTION_REFUSED', 'connection was refused'],
    ['ERR_CERT_AUTHORITY_INVALID', 'security certificate'],
    ['ERR_SSL_PROTOCOL_ERROR', 'secure connection'],
    ['ERR_UNSAFE_PORT', 'could not be reached'],
  ])('reports %s at once', async (code, words) => {
    const broken = site([netError(code)]);
    await expect(broken.open()).rejects.toThrow(words);
    expect(broken.retries()).toBe(0);
  });

  it('leaves other failures to the caller', async () => {
    const timeout = new errors.TimeoutError('slow');
    await expect(site([timeout]).open()).rejects.toBe(timeout);
    const download = new Error('page.goto: Download is starting');
    await expect(site([download]).open()).rejects.toBe(download);
  });
});
