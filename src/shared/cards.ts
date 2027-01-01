/** What the cards say: typed by the user, or else filled in from the first page. */
import type { CardKind, CardText, VideoCards } from './timeline/cards.ts';
import type { CapturedPage } from './types.ts';

export const TITLE_MAX_LENGTH = 60;
export const LINE_MAX_LENGTH = 80;

export interface CardDraft {
  isOn: boolean;
  /** Null until the user types, and then filled from the first page. */
  title: string | null;
  line: string | null;
}

export type CardDrafts = Record<CardKind, CardDraft>;

export const NEW_CARDS: CardDrafts = { opening: { isOn: false, title: null, line: null } };

type FirstPage = Pick<CapturedPage, 'title' | 'sourceUrl'>;

/** Cuts to what a text field holds, without leaving half of a character. */
function cut(text: string, maxLength: number): string {
  let kept = '';
  for (const character of text) {
    if (kept.length + character.length > maxLength) break;
    kept += character;
  }
  return kept.trim();
}

/** A page title without what usually follows the name: "Name | Tagline" gives "Name". */
export function titleFromPage(title: string): string {
  return cut(title.split(/\s[|:-]\s/)[0]!.trim(), TITLE_MAX_LENGTH);
}

export function cardText(_kind: CardKind, draft: CardDraft, page: FirstPage | undefined): CardText {
  return {
    title: draft.title ?? titleFromPage(page?.title ?? ''),
    line: draft.line ?? '',
  };
}

export function videoCards(drafts: CardDrafts, page: FirstPage | undefined): VideoCards {
  const inVideo = (kind: CardKind) => {
    const text = cardText(kind, drafts[kind], page);
    return drafts[kind].isOn && text.title.trim() !== '' ? text : null;
  };
  return { opening: inVideo('opening') };
}
