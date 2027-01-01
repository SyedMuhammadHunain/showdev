/**
 * Time of a video with cards around the shots. Each fade runs over the shots, so a card adds
 * exactly its own length and the camera keeps moving while it comes or goes. Pure.
 */
import { clamp } from './view.ts';

export const OPENING_SECONDS = 2;
export const CARD_FADE_SECONDS = 0.5;

const TEXT_IN_SECONDS = 0.5;
/** Shorter than the fade, so that no ghost of the text is left lying over the page. */
const TEXT_OUT_SECONDS = 0.35;
/** How far the text rises as it comes and goes, in video pixels. */
const RISE_PX = 28;

export interface CardText {
  title: string;
  /** Empty when there is no second line. */
  line: string;
}

export type CardKind = 'opening';

/** The cards that are in the video. */
export type VideoCards = Record<CardKind, CardText | null>;

export interface CardState {
  kind: CardKind;
  /** Of the whole card, background included. */
  opacity: number;
  textOpacity: number;
  /** Below its resting place when positive, in video pixels. */
  shiftPx: number;
}

export function cardSeconds(cards: VideoCards): number {
  return cards.opening ? OPENING_SECONDS : 0;
}

/** Cards can be looked at before the first shot, so the resting page then stands in for a second. */
function spanSeconds(shotsSeconds: number, cards: VideoCards): number {
  return cardSeconds(cards) > 0 ? Math.max(shotsSeconds, 2 * CARD_FADE_SECONDS) : shotsSeconds;
}

export function videoSeconds(shotsSeconds: number, cards: VideoCards): number {
  return spanSeconds(shotsSeconds, cards) + cardSeconds(cards);
}

/** Where the shots are at `seconds` of the video. They stand still while a card covers them. */
export function sequenceSecondsAt(seconds: number, shotsSeconds: number, cards: VideoCards): number {
  return clamp(seconds - (cards.opening ? OPENING_SECONDS : 0), 0, spanSeconds(shotsSeconds, cards));
}

/** 0 until `from`, 1 from `to`, easing between. */
function fade(seconds: number, from: number, to: number): number {
  const t = clamp((seconds - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
}

export function cardAt(seconds: number, cards: VideoCards): CardState | null {
  if (!cards.opening) return null;
  const opacity = 1 - fade(seconds, OPENING_SECONDS, OPENING_SECONDS + CARD_FADE_SECONDS);
  if (opacity <= 0) return null;
  const entered = fade(seconds, 0, TEXT_IN_SECONDS);
  const left = fade(seconds, OPENING_SECONDS, OPENING_SECONDS + TEXT_OUT_SECONDS);
  return {
    kind: 'opening',
    opacity,
    textOpacity: entered * (1 - left),
    shiftPx: RISE_PX * (1 - entered - left),
  };
}

/** A time at which the card is complete, for looking at it while it is edited. */
export function cardStillSeconds(): number {
  return (TEXT_IN_SECONDS + OPENING_SECONDS) / 2;
}

/** Where the paused preview rests to show a shot that starts at `shotStart`, clear of any card. */
export function restingSeconds(shotStart: number, cards: VideoCards): number {
  return cards.opening ? OPENING_SECONDS + Math.max(shotStart, CARD_FADE_SECONDS) : shotStart;
}
