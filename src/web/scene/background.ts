export type Background = 'white' | 'dark';

export type Rgb = [red: number, green: number, blue: number];

/** Relative luminance, from 0 to 1, of the backdrops where they come closest to the page. */
const BACKDROP_LUMINANCE = { white: 0.85, dark: 0.06 };

/** The background that most of the page's edge stands out from. Colours are sRGB, 0 to 255. */
export function pickBackground(edge: readonly Rgb[]): Background {
  let votesForWhite = 0;
  for (const colour of edge) {
    const page = luminance(colour);
    const isWhiteBetter =
      contrast(page, BACKDROP_LUMINANCE.white) > contrast(page, BACKDROP_LUMINANCE.dark);
    votesForWhite += isWhiteBetter ? 1 : -1;
  }
  return votesForWhite > 0 ? 'white' : 'dark';
}

// Both formulas are from WCAG 2.
function luminance(colour: Rgb): number {
  const [r, g, b] = colour.map((value) => {
    const c = value / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: number, b: number): number {
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
