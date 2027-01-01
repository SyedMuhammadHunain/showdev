import { describe, expect, it } from 'vitest';
import {
  backdropShades,
  countColours,
  isLight,
  parseColour,
  pickBackground,
  standsOut,
} from './background.ts';

const edge = (...colours: [number, number, number][]) => colours;
const black: [number, number, number] = [15, 15, 15];
const white: [number, number, number] = [255, 255, 255];

describe('pickBackground', () => {
  it.each([
    ['black', [0, 0, 0], 'white'],
    ['dark green', [20, 26, 20], 'white'],
    ['navy', [10, 20, 80], 'white'],
    ['white', [255, 255, 255], 'dark'],
    ['cream', [250, 243, 224], 'dark'],
    ['yellow', [255, 220, 0], 'dark'],
    ['middle grey', [150, 150, 150], 'dark'],
  ] as const)('puts a %s page on the background it stands out from', (_, colour, expected) => {
    expect(pickBackground([[...colour]])).toBe(expected);
  });

  it('goes with most of the edge when a page is mixed', () => {
    expect(pickBackground(edge(black, black, white))).toBe('white');
    expect(pickBackground(edge(black, white, white))).toBe('dark');
  });
});

describe('a colour typed by the user', () => {
  it.each([
    ['#1d3a5f', '#1d3a5f'],
    ['1D3A5F', '#1d3a5f'],
    [' #abc ', '#aabbcc'],
  ])('reads %j', (typed, colour) => {
    expect(parseColour(typed)).toBe(colour);
  });

  it.each(['', '#1d3a5', 'blue', '#12345g', '#1d3a5f00'])('refuses %j', (typed) => {
    expect(parseColour(typed)).toBeNull();
  });
});

describe('a colour as background', () => {
  it('is lit like White and Dark: a little lighter on one side, darker on the other', () => {
    const { low, high } = backdropShades('#4080c0');
    for (const [i, value] of [64, 128, 192].entries()) {
      expect(low[i]).toBeLessThan(value);
      expect(high[i]).toBeGreaterThan(value);
      // Still recognisably the chosen colour.
      expect(value - low[i]!).toBeLessThan(45);
      expect(high[i]! - value).toBeLessThan(25);
    }
  });

  it('takes the shadow and page edge of White when light, of Dark when dark', () => {
    expect(['white', '#dbe7ff', '#e3a857'].map((b) => isLight(b as '#000000'))).toEqual([true, true, true]);
    expect(['dark', '#1d3a5f', '#000000'].map((b) => isLight(b as '#000000'))).toEqual([false, false, false]);
  });

  it('is judged by whether most of the page edge stands out at 3:1', () => {
    const mostlyWhite = countColours(edge(white, white, white, black));
    expect(standsOut(mostlyWhite, '#1d3a5f')).toBe(true);
    expect(standsOut(mostlyWhite, '#e8eef7')).toBe(false);
    expect(standsOut(countColours(edge(black, black, white)), '#1d3a5f')).toBe(false);
  });

  it('counts equal colours together', () => {
    expect(countColours(edge(white, black, white))).toEqual([
      { colour: white, count: 2 },
      { colour: black, count: 1 },
    ]);
  });
});
