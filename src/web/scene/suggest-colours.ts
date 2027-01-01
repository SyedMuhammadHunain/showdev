/**
 * Backgrounds that belong to a website, worked out from the colours of its pages. No AI: the
 * accent is the most used vivid hue, and the suggestions are tints and shades of it. Pure.
 *
 * Colours are mixed in OKLCH (Björn Ottosson), where equal steps look equal: L is lightness,
 * C is strength of colour, h is hue in degrees.
 */
import {
  parseColour,
  rgbOf,
  standsOut,
  type Colour,
  type ColourCount,
  type Rgb,
} from './background.ts';

export interface Suggestion {
  name: string;
  colour: Colour;
}

const MOST = 5;
/** Closer than this, two backgrounds look like the same one. */
const MIN_DISTANCE = 0.06;

/** An accent covers at least this share of the pages. */
const MIN_ACCENT_SHARE = 0.002;
/** A second accent needs this much of the first one's weight, and a hue this far from it. */
const SECOND_WEIGHT = 0.15;
const SECOND_APART_DEGREES = 60;
const BIN_DEGREES = 10;
const BINS = 360 / BIN_DEGREES;

interface Lch {
  l: number;
  c: number;
  h: number;
}

interface Hue {
  h: number;
  c: number;
  weight: number;
}

/** Shades for behind light pages and tints for behind dark ones, as lightness and strength. */
const SHADES = {
  Midnight: { l: 0.22, c: 0.045 },
  Deep: { l: 0.32, c: 0.085 },
  Rich: { l: 0.43, c: 0.11 },
  Pale: { l: 0.955, c: 0.025 },
  Soft: { l: 0.895, c: 0.05 },
  Pastel: { l: 0.835, c: 0.08 },
};
type Shade = keyof typeof SHADES;

/** Tinted by no accent: [name, lightness, strength, hue]. */
const GREY_SITE = [
  ['Charcoal', 0.27, 0.008, 250],
  ['Slate', 0.37, 0.03, 255],
  ['Graphite', 0.2, 0.003, 250],
  ['Taupe', 0.33, 0.022, 60],
  ['Mist', 0.93, 0.01, 250],
  ['Sand', 0.875, 0.032, 80],
  ['Stone', 0.8, 0.008, 80],
] as const;

const isDarkWarm = (h: number, shade: Shade) => SHADES[shade].l < 0.5 && h >= 40 && h < 115;

/** Dark orange and gold look brown, and dark gold olive unless turned towards brown. */
function tinted(accent: Hue, shade: Shade): [string, Colour] {
  const { l, c } = SHADES[shade];
  const isBrown = isDarkWarm(accent.h, shade);
  const h = isBrown && accent.h > 60 ? 60 : accent.h;
  const name = `${shade} ${isBrown ? 'brown' : hueName(accent.h)}`;
  return [name, colourOf({ l, c: Math.min(c, accent.c), h })];
}

function hueName(h: number): string {
  const ends: [number, string][] = [
    [5, 'pink'],
    [40, 'red'],
    [75, 'orange'],
    [115, 'gold'],
    [170, 'green'],
    [225, 'teal'],
    [285, 'blue'],
    [300, 'violet'],
    [320, 'purple'],
    [345, 'magenta'],
  ];
  return ends.find(([end]) => h < end)?.[1] ?? 'pink';
}

/** The colours worth offering, best first. Which of them can be used depends on the page edges. */
function candidates([first, second]: Hue[]): [string, Colour][] {
  // Tinted with the accent where there is one, and a warm grey is not called slate.
  const isWarm = first !== undefined && (first.h < 115 || first.h >= 320);
  const neutral = GREY_SITE.map(([name, l, c, h]): [string, Colour] => [
    isWarm && name === 'Slate' ? 'Taupe' : name,
    colourOf({ l, c, h: first?.h ?? h }),
  ]);
  if (!first) return neutral;
  const of = (hue: Hue | undefined, ...shades: Shade[]) =>
    hue ? shades.map((shade) => tinted(hue, shade)) : [];
  return [
    ...of(first, 'Deep', 'Pale', 'Midnight', 'Soft'),
    // Pale tints of two hues look alike, so the second accent goes on to stronger ones while
    // there is still room for it.
    ...of(second, 'Deep', 'Pale', 'Soft', 'Pastel'),
    ...of(first, 'Rich', 'Pastel'),
    ...neutral.filter(([name]) => ['Slate', 'Taupe', 'Stone'].includes(name)),
    ...of(second, 'Midnight'),
    ...neutral,
  ];
}

export function suggestColours(
  pages: readonly ColourCount[],
  edge: readonly ColourCount[],
): Suggestion[] {
  if (edge.length === 0) return [];
  const chosen: Suggestion[] = [];
  for (const [name, colour] of candidates(accentsOf(pages))) {
    if (chosen.length === MOST) break;
    if (!standsOut(edge, colour)) continue;
    const isNew = chosen.every(
      (other) => other.name !== name && distanceBetween(other.colour, colour) >= MIN_DISTANCE,
    );
    if (isNew) chosen.push({ name, colour });
  }
  return chosen;
}

/** Up to two hues the website is coloured in. None for a grey one. */
function accentsOf(pages: readonly ColourCount[]): Hue[] {
  const coloured = pages.map(({ colour, count }) => ({ ...lchOf(colour), count }));
  const total = coloured.reduce((sum, { count }) => sum + count, 0);
  // Vivid colours first: a large tinted background must not outvote the buttons on it. A site with
  // none may still be tinted all over.
  const vivid = huesOf(
    coloured.filter(({ l, c }) => c >= 0.08 && l > 0.35 && l < 0.92),
    total,
  );
  return vivid.length > 0
    ? vivid
    : huesOf(
        coloured.filter(({ c }) => c >= 0.035),
        total,
      );
}

function huesOf(colours: readonly (Lch & { count: number })[], total: number): Hue[] {
  const bins = Array.from({ length: BINS }, () => ({ count: 0, weight: 0, c: 0, x: 0, y: 0 }));
  for (const { c, h, count } of colours) {
    const bin = bins[Math.floor(h / BIN_DEGREES) % BINS]!;
    const weight = count * c;
    bin.count += count;
    bin.weight += weight;
    bin.c += weight * c;
    bin.x += weight * Math.cos(toRadians(h));
    bin.y += weight * Math.sin(toRadians(h));
  }
  /** A peak with its neighbours, as one hue often falls on both sides of a boundary. */
  const around = (centre: number) => {
    const near = [-2, -1, 0, 1, 2].map((step) => bins[(centre + step + BINS) % BINS]!);
    const sum = (key: 'count' | 'weight' | 'c' | 'x' | 'y') =>
      near.reduce((total, bin) => total + bin[key], 0);
    const weight = sum('weight');
    const h = (Math.atan2(sum('y'), sum('x')) * 180) / Math.PI;
    return { count: sum('count'), weight, c: sum('c') / weight, h: (h + 360) % 360 };
  };
  const peaks = bins
    .map((_, i) => around(i))
    .filter((peak) => peak.count > 0 && peak.count >= total * MIN_ACCENT_SHARE)
    // Equal weights keep their order round the circle, so the answer never varies.
    .sort((a, b) => b.weight - a.weight);
  const [first] = peaks;
  if (!first) return [];
  const second = peaks.find((peak) => {
    const apart = Math.abs(peak.h - first.h);
    return (
      Math.min(apart, 360 - apart) >= SECOND_APART_DEGREES &&
      peak.weight >= first.weight * SECOND_WEIGHT
    );
  });
  return second ? [first, second] : [first];
}

/** How different two colours look, as a distance in OKLab. */
export function distanceBetween(a: Colour, b: Colour): number {
  const [p, q] = [lchOf(rgbOf(a)), lchOf(rgbOf(b))];
  const ab = ({ c, h }: Lch) => [c * Math.cos(toRadians(h)), c * Math.sin(toRadians(h))] as const;
  const [[pa, pb], [qa, qb]] = [ab(p), ab(q)];
  return Math.hypot(p.l - q.l, pa - qa, pb - qb);
}

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

function lchOf(rgb: Rgb): Lch {
  const [r, g, b] = rgb.map((value) => {
    const c = value / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const labA = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const labB = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return {
    l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    c: Math.hypot(labA, labB),
    h: ((Math.atan2(labB, labA) * 180) / Math.PI + 360) % 360,
  };
}

function colourOf({ l, c, h }: Lch): Colour {
  const a = c * Math.cos(toRadians(h));
  const b = c * Math.sin(toRadians(h));
  const long = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const medium = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const short = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const linear = [
    4.0767416621 * long - 3.3077115913 * medium + 0.2309699292 * short,
    -1.2684380046 * long + 2.6097574011 * medium - 0.3413193965 * short,
    -0.0041960863 * long - 0.7034186147 * medium + 1.707614701 * short,
  ];
  // Too strong for a screen: the same colour, a little greyer.
  if (c > 0.002 && linear.some((value) => value < -0.001 || value > 1.001)) {
    return colourOf({ l, c: c - 0.002, h });
  }
  const hex = linear
    .map((value) => {
      const v = Math.min(1, Math.max(0, value));
      const srgb = v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
      return Math.round(srgb * 255)
        .toString(16)
        .padStart(2, '0');
    })
    .join('');
  return parseColour(hex)!;
}
