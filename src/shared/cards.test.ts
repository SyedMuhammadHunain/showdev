import { describe, expect, it } from 'vitest';
import { cardText, NEW_CARDS, titleFromPage, videoCards, type CardDraft } from './cards.ts';

const page = { title: 'Harbour Notes | A journal', sourceUrl: 'https://harbour.example/' };
const on: CardDraft = { isOn: true, title: null, line: null };

describe('titleFromPage', () => {
  it.each([
    ['Harbour Notes | A journal', 'Harbour Notes'],
    ['Harbour Notes - A journal', 'Harbour Notes'],
    ['Harbour Notes : A journal | Home', 'Harbour Notes'],
    ['E-commerce: made simple', 'E-commerce: made simple'],
    ['Plain', 'Plain'],
  ])('reads "%s" as "%s"', (title, expected) => {
    expect(titleFromPage(title)).toBe(expected);
  });

  it('cuts at 60 characters without splitting an emoji', () => {
    expect(titleFromPage('a'.repeat(70))).toBe('a'.repeat(60));
    expect(titleFromPage(`${'a'.repeat(59)}🚀 more`)).toBe('a'.repeat(59));
  });
});

describe('the cards of a video', () => {
  it('are off to begin with', () => {
    expect(videoCards(NEW_CARDS, page)).toEqual({ opening: null });
  });

  it('fills the opening title from the first page and leaves the second line empty', () => {
    expect(cardText('opening', on, page)).toEqual({ title: 'Harbour Notes', line: '' });
  });

  it('keeps what the user typed, also when that is nothing', () => {
    expect(cardText('opening', { ...on, title: 'My new site', line: 'Ada Quill' }, page)).toEqual({
      title: 'My new site',
      line: 'Ada Quill',
    });
    expect(cardText('opening', { ...on, title: '' }, page).title).toBe('');
  });

  it('leaves out a card whose title is empty', () => {
    expect(videoCards({ opening: { ...on, title: '  ', line: 'Ada Quill' } }, page)).toEqual({
      opening: null,
    });
  });
});
