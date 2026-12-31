import { CaptureError } from './errors.ts';

/** Turns what the user typed into a full http(s) URL. */
export function parseSiteUrl(input: string): string {
  const text = input.trim();
  let candidate = text;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) {
    // A colon not followed by a port number is another scheme, such as mailto: or javascript:.
    if (/^[a-z][a-z0-9+.-]*:(?!\d)/i.test(text)) throw invalidUrl();
    const isLocal = /^(localhost|127\.0\.0\.1)([:/?#]|$)/i.test(text);
    candidate = `${isLocal ? 'http' : 'https'}://${text}`;
  }

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    throw invalidUrl();
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw invalidUrl();
  return url.href;
}

function invalidUrl(): CaptureError {
  return new CaptureError(
    'INVALID_URL',
    'That does not look like a website link. Try something like https://example.com.',
  );
}
