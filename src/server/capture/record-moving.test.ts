import { describe, expect, it } from 'vitest';
import { mergeTouching } from './record-moving.ts';

const box = (x: number, y: number, width: number, height: number) => ({ x, y, width, height });

describe('mergeTouching', () => {
  it('keeps separate areas separate', () => {
    expect(mergeTouching([box(0, 0, 10, 10), box(50, 0, 10, 10)])).toHaveLength(2);
  });
  it('joins a chain through a box that arrives last', () => {
    expect(mergeTouching([box(0, 0, 10, 10), box(20, 0, 10, 10), box(5, 0, 20, 10)])).toEqual([
      box(0, 0, 30, 10),
    ]);
  });
  it('keeps areas apart that would be taller than the limit together', () => {
    expect(mergeTouching([box(0, 0, 10, 60), box(0, 50, 10, 60)], 100)).toHaveLength(2);
  });
  it('drops empty boxes', () => {
    expect(mergeTouching([box(0, 0, 0, 10)])).toEqual([]);
  });
});
