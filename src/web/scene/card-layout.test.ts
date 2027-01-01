import { describe, expect, it } from 'vitest';
import { layoutText, secondSizePx, textDirection } from './card-layout.ts';

/** Every visible character is as wide as six tenths of the size, whatever it is. */
const measure = (text: string, sizePx: number) =>
  [...new Intl.Segmenter().segment(text)].length * sizePx * 0.6;

const MAX_WIDTH = 1200;
const SIZE = 100; // 20 characters to a line.
const layout = (text: string) => layoutText(text, SIZE, MAX_WIDTH, measure);

function expectInside({ lines, sizePx }: ReturnType<typeof layout>): void {
  expect(lines.length).toBeLessThanOrEqual(2);
  for (const line of lines) expect(measure(line, sizePx)).toBeLessThanOrEqual(MAX_WIDTH);
}

describe('layoutText', () => {
  it('keeps short words on one line at full size', () => {
    expect(layout('Harbour Notes')).toEqual({ lines: ['Harbour Notes'], sizePx: SIZE });
  });

  it('wraps to two lines of like length before making anything smaller', () => {
    expect(layout('A journal of the quiet harbour')).toEqual({
      lines: ['A journal of the', 'quiet harbour'],
      sizePx: SIZE,
    });
  });

  it('gets smaller when two lines are not enough', () => {
    const laid = layout('A journal of the quiet harbour and all its boats');
    expect(laid.sizePx).toBeLessThan(SIZE);
    expect(laid.sizePx).toBeGreaterThan(SIZE * 0.6);
    expect(laid.lines).toHaveLength(2);
    expect(laid.lines.join(' ')).toBe('A journal of the quiet harbour and all its boats');
    expectInside(laid);
  });

  it('breaks a long link after a slash or a dot, losing nothing', () => {
    const link = 'harbour.example/journal/2027/the-longest-night';
    const laid = layout(link);
    expect(laid.lines).toHaveLength(2);
    expect(laid.lines[0]).toMatch(/[/.-]$/);
    expect(laid.lines.join('')).toBe(link);
    expectInside(laid);
  });

  it('makes one long word smaller rather than cutting it', () => {
    const laid = layout('Harbourmastersoffice12345');
    expect(laid.lines).toEqual(['Harbourmastersoffice12345']);
    expectInside(laid);
  });

  it('cuts a word that would otherwise become tiny', () => {
    const word = 'W'.repeat(60);
    const laid = layout(word);
    expect(laid.lines.join('')).toBe(word);
    expect(laid.sizePx).toBeGreaterThanOrEqual(36);
    expectInside(laid);
  });

  it('never cuts an emoji apart', () => {
    const family = '👨‍👩‍👧‍👦';
    const laid = layout(family.repeat(45));
    expect(laid.lines.join('')).toBe(family.repeat(45));
    for (const line of laid.lines) expect(line.length % family.length).toBe(0);
    expectInside(laid);
  });

  it('never cuts an Urdu word, whose letters are joined', () => {
    const word = 'ب'.repeat(60);
    const laid = layout(word);
    expect(laid.lines).toEqual([word]);
    expectInside(laid);
  });

  it('breaks Urdu between words, first words first', () => {
    const words = 'یہ ایک پرسکون بندرگاہ کی ڈائری ہے';
    const laid = layout(words);
    expect(laid.lines).toHaveLength(2);
    expect(laid.lines.join(' ')).toBe(words);
    expectInside(laid);
  });
});

describe('secondSizePx', () => {
  it('keeps the second line at its full size under a title of full size', () => {
    expect(secondSizePx(112, 60)).toBe(60);
  });

  it('keeps it clearly smaller than a title that had to shrink', () => {
    expect(secondSizePx(48, 60)).toBe(36);
  });
});

describe('textDirection', () => {
  it.each([
    ['Harbour Notes', 'ltr'],
    ['harbour.example', 'ltr'],
    ['میری ڈائری', 'rtl'],
    ['2027: میری ڈائری', 'rtl'],
    ['🚀 שלום', 'rtl'],
    ['123 🚀', 'ltr'],
  ])('reads %s as %s', (text, direction) => {
    expect(textDirection(text)).toBe(direction);
  });
});
