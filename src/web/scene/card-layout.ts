/** Where a card's words break and how large they are. Pure: the caller measures. */

export interface LaidText {
  /** One or two. */
  lines: string[];
  sizePx: number;
}

export type Measure = (text: string, sizePx: number) => number;

/** Below this share of the full size, words are cut before they get any smaller. */
const FLOOR_SHARE = 0.6;
const MIN_SIZE_PX = 24;
const SIZE_STEP_PX = 2;
/** Words longer than this may break after their punctuation, as links do. */
const LONG_WORD_LENGTH = 20;
/** Scripts whose letters join up, so that a cut word would change its shape. */
const JOINED = /[\p{Script=Arabic}\p{Script=Syriac}\p{Script=Nko}]/u;
const RIGHT_TO_LEFT =
  /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}]/u;

/** The second line's size, which stays clearly below the title's however far that has shrunk. */
export function secondSizePx(titleSizePx: number, fullSizePx: number): number {
  return Math.min(fullSizePx, Math.round(titleSizePx * 0.75));
}

/** As the text fields do with dir="auto": the first letter decides. */
export function textDirection(text: string): 'ltr' | 'rtl' {
  const first = /\p{L}/u.exec(text)?.[0] ?? '';
  return RIGHT_TO_LEFT.test(first) ? 'rtl' : 'ltr';
}

const graphemes = (text: string) =>
  Array.from(new Intl.Segmenter().segment(text), ({ segment }) => segment);

/** Parts that add up to the text, between which a line may break. */
function parts(text: string, isCuttable: boolean): string[] {
  const words = text.match(/\S+\s*/g) ?? [];
  return words.flatMap((word) => {
    const pieces = word.length > LONG_WORD_LENGTH ? word.split(/(?<=[/?&=_.-])/) : [word];
    if (!isCuttable) return pieces;
    return pieces.flatMap((piece) => (JOINED.test(piece) ? [piece] : graphemes(piece)));
  });
}

/** One line if it fits, else the two lines closest in width. Null when neither fits. */
function fit(
  pieces: readonly string[],
  sizePx: number,
  maxWidthPx: number,
  measure: Measure,
): string[] | null {
  const whole = pieces.join('').trim();
  if (measure(whole, sizePx) <= maxWidthPx) return [whole];
  let best: string[] | null = null;
  let bestWidth = maxWidthPx;
  for (let i = 1; i < pieces.length; i += 1) {
    const lines = [pieces.slice(0, i), pieces.slice(i)].map((half) => half.join('').trim());
    const width = Math.max(...lines.map((line) => measure(line, sizePx)));
    if (width <= bestWidth) {
      best = lines;
      bestWidth = width;
    }
  }
  return best;
}

/** At most two lines, no wider than `maxWidthPx`, as large as that allows up to `sizePx`. */
export function layoutText(
  text: string,
  sizePx: number,
  maxWidthPx: number,
  measure: Measure,
): LaidText {
  const attempts = [
    { pieces: parts(text, false), smallest: sizePx * FLOOR_SHARE },
    { pieces: parts(text, true), smallest: MIN_SIZE_PX },
  ];
  for (const { pieces, smallest } of attempts) {
    for (let size = sizePx; size >= smallest; size -= SIZE_STEP_PX) {
      const lines = fit(pieces, size, maxWidthPx, measure);
      if (lines) return { lines, sizePx: size };
    }
  }
  // Nothing a card can hold gets here; drawing squeezes it into the width.
  return { lines: [text.trim()], sizePx: MIN_SIZE_PX };
}
