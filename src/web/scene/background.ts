export type Colour = `#${string}`;
export type Background = 'white' | 'dark' | Colour;

export type Rgb = [red: number, green: number, blue: number];

export interface ColourCount {
  colour: Rgb;
  count: number;
}

/** Relative luminance, from 0 to 1, of the backdrops where they come closest to the page. */
const BACKDROP_LUMINANCE = { white: 0.85, dark: 0.06 };

/** Above this, black stands out from a colour better than white does. */
const LIGHT_LUMINANCE = 0.179;

/** Added to a coloured backdrop in one corner, sRGB 0 to 1. */
export const WARMTH: Rgb = [0.016, 0.008, 0];

/** The background that most of the page's edge stands out from. Colours are sRGB, 0 to 255. */
export function pickBackground(edge: readonly Rgb[]): 'white' | 'dark' {
  let votesForWhite = 0;
  for (const colour of edge) {
    const page = luminance(colour);
    const isWhiteBetter =
      contrast(page, BACKDROP_LUMINANCE.white) > contrast(page, BACKDROP_LUMINANCE.dark);
    votesForWhite += isWhiteBetter ? 1 : -1;
  }
  return votesForWhite > 0 ? 'white' : 'dark';
}

export function isColour(background: Background): background is Colour {
  return background.startsWith('#');
}

/** A code such as "#1d3a5f" or "abc" as six digits, or null when it is neither. */
export function parseColour(text: string): Colour | null {
  const digits = /^\s*#?([0-9a-f]{6}|[0-9a-f]{3})\s*$/i.exec(text)?.[1];
  if (!digits) return null;
  const long = digits.length === 3 ? [...digits].map((digit) => digit + digit).join('') : digits;
  return `#${long.toLowerCase()}`;
}

export function rgbOf(colour: Colour): Rgb {
  const value = Number.parseInt(colour.slice(1), 16);
  return [value >> 16, (value >> 8) & 255, value & 255];
}

/** True for backgrounds that a soft shadow and a grey page edge suit. */
export function isLight(background: Background): boolean {
  if (!isColour(background)) return background === 'white';
  return luminance(rgbOf(background)) > LIGHT_LUMINANCE;
}

/**
 * The two ends of the soft light on a coloured backdrop. Light colours get a gentler ramp, as
 * White does.
 */
export function backdropShades(colour: Colour): { low: Rgb; high: Rgb } {
  const shade = isLight(colour) ? 0.09 : 0.18;
  const base = rgbOf(colour);
  return {
    low: base.map((value) => value * (1 - shade)) as Rgb,
    high: base.map((value) => value + (255 - value) * 0.07) as Rgb,
  };
}

export function countColours(colours: readonly Rgb[]): ColourCount[] {
  const counts = new Map<number, ColourCount>();
  for (const colour of colours) addColour(counts, colour);
  return [...counts.values()];
}

/** `drop` bits are ignored in each channel, so that near-equal colours count as one. */
export function addColour(counts: Map<number, ColourCount>, colour: Rgb, drop = 0): void {
  const [r, g, b] = colour;
  const key = ((r >> drop) << 16) | ((g >> drop) << 8) | (b >> drop);
  const counted = counts.get(key);
  if (counted) counted.count += 1;
  else counts.set(key, { colour, count: 1 });
}

/** The share of the page edge that has a contrast of 3:1 against every part of a colour. */
export function standingOut(edge: readonly ColourCount[], colour: Colour): number {
  const { low, high } = backdropShades(colour);
  const lightest = high.map((value, i) => Math.min(255, value + WARMTH[i]! * 255)) as Rgb;
  const [dim, bright] = [luminance(low), luminance(lightest)];
  let total = 0;
  let clear = 0;
  for (const { colour: pixel, count } of edge) {
    const page = luminance(pixel);
    total += count;
    // Between the two shades the contrast would drop to nothing.
    const isOutside = page < dim || page > bright;
    if (isOutside && contrast(page, dim) >= 3 && contrast(page, bright) >= 3) clear += count;
  }
  return total === 0 ? 1 : clear / total;
}

export function standsOut(edge: readonly ColourCount[], colour: Colour): boolean {
  return standingOut(edge, colour) > 0.5;
}

// Both formulas are from WCAG 2.
export function luminance(colour: Rgb): number {
  const [r, g, b] = colour.map((value) => {
    const c = value / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: number, b: number): number {
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
