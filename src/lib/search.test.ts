import { describe, expect, it } from 'vitest';
import type { Card, Library } from '../types';
import { cardMatches, searchLibrary } from './search';

const flash = (id: string, front: string, back: string): Card => ({ id, type: 'flashcard', front, back });

describe('cardMatches', () => {
  const card = flash('c1', 'die Straße', 'the street');

  it('matches any text on the card, ignoring case and accents', () => {
    expect(cardMatches(card, 'STRASSE')).toBe(true);
    expect(cardMatches(card, 'Street')).toBe(true);
  });

  it('needs every word of the query', () => {
    expect(cardMatches(card, 'die street')).toBe(true);
    expect(cardMatches(card, 'die house')).toBe(false);
  });

  it('matches everything when the query is empty', () => {
    expect(cardMatches(card, '  ')).toBe(true);
  });

  it('does not search ids', () => {
    expect(cardMatches(card, 'c1')).toBe(false);
  });
});

describe('searchLibrary', () => {
  it('finds cards across decks', () => {
    const lib = {
      decks: [
        { id: 'a', title: 'A', language: { target: 'de', native: 'en' }, cards: [flash('1', 'Haus', 'house')] },
        { id: 'b', title: 'B', language: { target: 'de', native: 'en' }, cards: [flash('2', 'Hund', 'dog')] },
      ],
    } as unknown as Library;
    expect(searchLibrary(lib, 'hund').map((h) => h.deckId)).toEqual(['b']);
    expect(searchLibrary(lib, '')).toEqual([]);
  });
});
