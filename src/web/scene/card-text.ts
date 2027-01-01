/**
 * Draws a card's words, on a clear canvas the size of the video. Only fonts already on the
 * computer are used, so drawing is done at once and needs no loading.
 */
import { VIDEO_HEIGHT_PX, VIDEO_WIDTH_PX } from '../../shared/config.ts';
import type { CardText } from '../../shared/timeline/cards.ts';
import type { Background } from './background.ts';
import { layoutText, secondSizePx, textDirection } from './card-layout.ts';

// Named for right-to-left scripts, which the system font may lack and the computer's own fallback
// may then set in a fixed-width face. The emoji fonts come first, or FreeSerif would draw some emoji
// in black. Fonts that are not installed are passed over.
const FONT_FAMILY = [
  'system-ui',
  '"Apple Color Emoji"',
  '"Segoe UI Emoji"',
  '"Noto Color Emoji"',
  '"Noto Naskh Arabic"',
  '"Noto Sans Arabic"',
  '"Noto Sans Hebrew"',
  'FreeSerif',
  'sans-serif',
].join(', ');
/** Within the middle 80% of the picture, with room for letters that reach past their width. */
const MAX_TEXT_WIDTH_PX = VIDEO_WIDTH_PX * 0.76;
const TITLE = { sizePx: 112, weight: 700 };
const LINE = { sizePx: 60, weight: 400 };
const LINE_HEIGHT = 1.25;
/** Arabic and Hebrew letters and marks reach further above and below. */
const RIGHT_TO_LEFT_LINE_HEIGHT = 1.5;
/** Between title and second line, with the rule in the middle. */
const GAP_PX = 104;
const RULE = { widthPx: 112, heightPx: 6 };

// At least 7:1 against the lightest or darkest part of each backdrop where words may be.
const INK: Record<Background, { title: string; line: string; rule: string }> = {
  dark: { title: '#ffffff', line: '#f4f6f8', rule: '#e3a857' },
  white: { title: '#12161b', line: '#39414b', rule: '#b9771f' },
};

export function drawCard(
  context: CanvasRenderingContext2D,
  text: CardText,
  background: Background,
): void {
  context.clearRect(0, 0, VIDEO_WIDTH_PX, VIDEO_HEIGHT_PX);
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  const centreX = VIDEO_WIDTH_PX / 2;
  const font = (weight: number, sizePx: number) => `${weight} ${sizePx}px ${FONT_FAMILY}`;

  function lay(words: string, sizePx: number, weight: number, ink: string) {
    const direction = textDirection(words);
    context.direction = direction;
    const laid = layoutText(words, sizePx, MAX_TEXT_WIDTH_PX, (part, size) => {
      context.font = font(weight, size);
      return context.measureText(part).width;
    });
    const spacing = direction === 'rtl' ? RIGHT_TO_LEFT_LINE_HEIGHT : LINE_HEIGHT;
    return { ...laid, ink, weight, direction, lineHeightPx: laid.sizePx * spacing };
  }

  const title = lay(text.title.trim(), TITLE.sizePx, TITLE.weight, INK[background].title);
  const blocks = [title];
  const second = text.line.trim();
  if (second !== '') {
    const sizePx = secondSizePx(title.sizePx, LINE.sizePx);
    blocks.push(lay(second, sizePx, LINE.weight, INK[background].line));
  }
  const total = blocks.reduce(
    (sum, block) => sum + block.lines.length * block.lineHeightPx,
    GAP_PX * (blocks.length - 1),
  );

  let top = (VIDEO_HEIGHT_PX - total) / 2;
  blocks.forEach((block, i) => {
    if (i > 0) {
      context.fillStyle = INK[background].rule;
      context.beginPath();
      context.roundRect(
        centreX - RULE.widthPx / 2,
        top + (GAP_PX - RULE.heightPx) / 2,
        RULE.widthPx,
        RULE.heightPx,
        RULE.heightPx / 2,
      );
      context.fill();
      top += GAP_PX;
    }
    context.font = font(block.weight, block.sizePx);
    context.fillStyle = block.ink;
    context.direction = block.direction;
    for (const line of block.lines) {
      // The last argument squeezes words that are still too wide.
      context.fillText(line, centreX, top + block.lineHeightPx / 2, MAX_TEXT_WIDTH_PX);
      top += block.lineHeightPx;
    }
  });
}
