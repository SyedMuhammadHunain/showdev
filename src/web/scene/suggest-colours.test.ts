import { describe, expect, it } from 'vitest';
import {
  parseColour,
  rgbOf,
  standingOut,
  type ColourCount,
  type Rgb,
} from './background.ts';
import { distanceBetween, suggestColours } from './suggest-colours.ts';

const counted = (...parts: [code: string, count: number][]): ColourCount[] =>
  parts.map(([code, count]) => ({ colour: rgbOf(parseColour(code)!), count }));

/** What a page is made of, and what runs down its sides. */
const site = (edge: string, ...rest: [string, number][]) => ({
  pages: counted([edge, 800], ...rest),
  edge: counted([edge, 100]),
});

const themes = {
  blue: site('#ffffff', ['#2563eb', 90], ['#111827', 60]),
  orange: site('#fffaf5', ['#ea580c', 90], ['#1c1917', 60]),
  grey: site('#f4f4f5', ['#71717a', 90], ['#18181b', 60]),
  night: site('#0b1020', ['#f97316', 40], ['#e5e7eb', 60]),
  twoAccents: site('#ffffff', ['#7c3aed', 90], ['#059669', 70]),
};

const suggest = ({ pages, edge }: (typeof themes)['blue']) => suggestColours(pages, edge);
const names = (theme: (typeof themes)['blue']) => suggest(theme).map(({ name }) => name);
/** How far apart the channels are: near 0 for greys. */
const saturation = ([r, g, b]: Rgb) => Math.max(r, g, b) - Math.min(r, g, b);

describe.each(Object.entries(themes))('suggestions for a %s website', (_, theme) => {
  it('are 4 or 5 named colours, all different', () => {
    const suggestions = suggest(theme);
    expect(suggestions.length).toBeGreaterThanOrEqual(4);
    expect(suggestions.length).toBeLessThanOrEqual(5);
    expect(new Set(names(theme)).size).toBe(suggestions.length);
    for (const [i, a] of suggestions.entries()) {
      for (const b of suggestions.slice(i + 1)) {
        expect(distanceBetween(a.colour, b.colour), `${a.name}, ${b.name}`).toBeGreaterThanOrEqual(0.06);
      }
    }
  });

  it('are all colours the page edge stands out from', () => {
    for (const { colour, name } of suggest(theme)) {
      expect(standingOut(theme.edge, colour), name).toBe(1);
    }
  });

  it('are the same every time', () => {
    expect(suggest(theme)).toEqual(suggest(theme));
  });

  it('are neither muddy mid-tones nor harsh fills', () => {
    for (const { colour, name } of suggest(theme)) {
      expect(saturation(rgbOf(colour)), name).toBeLessThan(150);
    }
  });
});

describe('what the suggestions are made from', () => {
  it.each([
    ['blue', /blue$/],
    ['orange', /(orange|brown)$/],
    ['night', /orange$/],
  ] as const)('is the accent of a %s website', (theme, hue) => {
    const ofAccent = names(themes[theme]).filter((name) => hue.test(name));
    expect(ofAccent.length).toBeGreaterThanOrEqual(3);
  });

  it('is both accents when there are two', () => {
    const all = names(themes.twoAccents).join(', ');
    expect(all).toMatch(/violet/);
    expect(all).toMatch(/teal|green/);
  });

  it('is soft neutrals for a grey website', () => {
    for (const { colour, name } of suggest(themes.grey)) {
      expect(saturation(rgbOf(colour)), name).toBeLessThan(45);
    }
  });

  it('gives dark colours to a light page and light ones to a dark page', () => {
    for (const { colour } of suggest(themes.blue)) expect(Math.max(...rgbOf(colour))).toBeLessThan(170);
    for (const { colour } of suggest(themes.night)) expect(Math.min(...rgbOf(colour))).toBeGreaterThan(150);
  });

  it('is nothing when the page edges leave no colour that works', () => {
    const halfAndHalf = counted(['#000000', 50], ['#ffffff', 50]);
    expect(suggestColours(halfAndHalf, halfAndHalf)).toEqual([]);
    expect(suggestColours([], [])).toEqual([]);
  });
});

// Mixes where the second accent's tints come close to the first's.
describe.each([
  ['magenta, blue and teal', ['#c026d3', '#3b82f6', '#14b8a6'], /magenta$/, /blue$/],
  ['purple and red', ['#a855f7', '#f43f5e'], /purple$/, /red$/],
  ['orange and magenta', ['#ea580c', '#c026d3'], /(orange|brown)$/, /magenta$/],
] as const)('a website in %s', (_, accents, first, second) => {
  it.each(['#0a0a0c', '#ffffff'])('is offered both main accents on %s', (paper) => {
    // Earlier accents cover more of the page.
    const parts = accents.map((code, i): [string, number] => [code, 90 - i * 30]);
    const offered = names(site(paper, ...parts));
    const count = (hue: RegExp) => offered.filter((name) => hue.test(name)).length;
    expect(count(first), offered.join()).toBeGreaterThanOrEqual(2);
    expect(count(second), offered.join()).toBeGreaterThanOrEqual(1);
  });
});

it.each([
  ['#ec4899', 'pink'],
  ['#d946ef', 'magenta'],
  ['#a855f7', 'purple'],
  ['#7c3aed', 'violet'],
])('calls the tints of %s %s', (code, hue) => {
  const ofAccent = names(site('#0a0a0c', [code, 90])).filter((name) => name.endsWith(` ${hue}`));
  expect(ofAccent.length).toBeGreaterThanOrEqual(3);
});
