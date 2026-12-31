import { describe, expect, it } from 'vitest';
import { pickBackground } from './background.ts';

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
