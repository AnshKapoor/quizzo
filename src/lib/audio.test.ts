import { describe, expect, it } from 'vitest';
import type { Card, Library } from '../types';
import { isAudioSource } from './audio';
import { inlineDeckImages, normalizeImages, referencedImages, resolveImage } from './image';
import { validateCard } from './validate';

const clip = 'data:audio/webm;base64,GkXfowEAAAAAAAAfQoaBAUL3gQFC8oEEQvOBCEKCQAR3ZWJtQoeBAkKFgQIYU4BnQI0V';
const card = (extra: object): Card => ({ id: 'c1', type: 'flashcard', front: 'Haus', back: 'house', ...extra }) as Card;

describe('audio on cards', () => {
  it('accepts clips, links and library references only', () => {
    expect(isAudioSource(clip)).toBe(true);
    expect(isAudioSource('https://example.com/a.mp3')).toBe(true);
    expect(isAudioSource('img:abc-1')).toBe(true);
    expect(isAudioSource('data:image/png;base64,AAAA')).toBe(false);
    expect(isAudioSource('javascript:alert(1)')).toBe(false);
  });

  it('is validated on cards', () => {
    expect(validateCard(card({ audio: clip }))).toBeNull();
    expect(validateCard(card({ audio: 'nope' }))).toMatch(/audio/);
  });

  it('is filed into the image store and inlined again for deck files', () => {
    const lib = { decks: [{ id: 'd', title: 'D', language: { target: 'de', native: 'en' }, cards: [card({ audio: clip })] }] } as unknown as Library;
    const out = normalizeImages(lib);
    const ref = out.decks[0].cards[0].audio!;
    expect(ref.startsWith('img:')).toBe(true);
    expect(out.images![ref.slice(4)]).toBe(clip);
    expect(referencedImages(out).size).toBe(1);
    expect(resolveImage(ref, out.images)).toBe(clip);
    expect(inlineDeckImages(out.decks[0], out.images).cards[0].audio).toBe(clip);
  });

  it('drops a clip no card uses any more', () => {
    const lib = { decks: [{ id: 'd', title: 'D', language: { target: 'de', native: 'en' }, cards: [card({ audio: clip })] }] } as unknown as Library;
    const filed = normalizeImages(lib);
    const gone = normalizeImages({ ...filed, decks: [{ ...filed.decks[0], cards: [card({})] }] });
    expect(gone.images).toBeUndefined();
  });
});
