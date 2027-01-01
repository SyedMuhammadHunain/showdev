/**
 * Draws a card's words, on a clear canvas the size of the video. Only fonts already on the
 * computer are used, so drawing is done at once and needs no loading.
 */
import { VIDEO_HEIGHT_PX, VIDEO_WIDTH_PX } from '../../shared/config.ts';
import type { CardText } from '../../shared/timeline/cards.ts';
import type { Background } from './background.ts';

const FONT_FAMILY = 'system-ui, sans-serif';
/** Within the middle 80% of the picture. */
const MAX_TEXT_WIDTH_PX = VIDEO_WIDTH_PX * 0.76;
const TITLE = { sizePx: 112, weight: 700 };
const LINE = { sizePx: 48, weight: 400 };
/** Between title and second line, with the rule in the middle. */
const GAP_PX = 104;
const RULE = { widthPx: 112, heightPx: 6 };

// At least 7:1 against the lightest or darkest part of each backdrop behind the text.
const INK: Record<Background, { title: string; line: string; rule: string }> = {
  dark: { title: '#ffffff', line: '#eef2f5', rule: '#e3a857' },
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
  const blocks = [
    { words: text.title.trim(), ink: INK[background].title, ...TITLE },
    { words: text.line.trim(), ink: INK[background].line, ...LINE },
  ].filter((block) => block.words !== '');
  const height = (block: { sizePx: number }) => block.sizePx * 1.25;
  const total = blocks.reduce((sum, block) => sum + height(block), GAP_PX * (blocks.length - 1));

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
    context.font = `${block.weight} ${block.sizePx}px ${FONT_FAMILY}`;
    context.fillStyle = block.ink;
    // The last argument squeezes words that are too wide.
    context.fillText(block.words, centreX, top + height(block) / 2, MAX_TEXT_WIDTH_PX);
    top += height(block);
  });
}
