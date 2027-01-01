import { describe, expect, it } from 'vitest';
import { addressOf, cardText, NEW_CARDS, titleFromPage, videoCards, type CardDraft } from './cards.ts';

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

describe('addressOf', () => {
  it.each([
    ['https://harbour.example/', 'harbour.example'],
    ['https://harbour.example/journal/', 'harbour.example/journal'],
    ['http://localhost:3000/', 'localhost:3000'],
    ['https://harbour.example/caf%C3%A9?a=1', 'harbour.example/café?a=1'],
    ['https://harbour.example/100%', 'harbour.example/100%'],
  ])('shows %s as %s', (url, expected) => {
    expect(addressOf(url)).toBe(expected);
  });

  it('cuts at 80 characters', () => {
    expect(addressOf(`https://${'a'.repeat(100)}.example/`)).toHaveLength(80);
  });
});

describe('the cards of a video', () => {
  it('are off to begin with', () => {
    expect(videoCards(NEW_CARDS, page)).toEqual({ opening: null, closing: null });
  });

  it('fills the opening title from the first page and leaves the second line empty', () => {
    expect(cardText('opening', on, page)).toEqual({ title: 'Harbour Notes', line: '' });
  });

  it('fills the closing card with the name and the address', () => {
    expect(cardText('closing', on, page)).toEqual({
      title: 'Harbour Notes',
      line: 'harbour.example',
    });
  });

  it('keeps what the user typed, also when that is nothing', () => {
    expect(cardText('opening', { ...on, title: 'My new site', line: 'Ada Quill' }, page)).toEqual({
      title: 'My new site',
      line: 'Ada Quill',
    });
    expect(cardText('opening', { ...on, title: '' }, page).title).toBe('');
  });

  it('leaves out a card whose title is empty', () => {
    const untitled = { ...on, title: '  ', line: 'Ada Quill' };
    expect(videoCards({ opening: untitled, closing: untitled }, page)).toEqual({
      opening: null,
      closing: null,
    });
  });
});
