// Searching cards: every piece of text on a card counts, whatever its type.
import type { Card, Library } from '../types';
import { CARD_KIND_LABELS, cardKind } from './cardForm';

/** Lower-case, accent-free text so "uber" finds "über" and "STRASSE" finds "straße". */
const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/ß/g, 'ss')
    .toLowerCase();

/** Every string on a card (prompts, answers, tags, ...), skipping ids and image references. */
function strings(value: unknown, out: string[], key = ''): string[] {
  if (typeof value === 'string') {
    if (key !== 'id' && key !== 'image' && key !== 'type') out.push(value);
  } else if (Array.isArray(value)) value.forEach((v) => strings(v, out, key));
  else if (value && typeof value === 'object')
    for (const [k, v] of Object.entries(value)) strings(v, out, k);
  return out;
}

/** The searchable text of a card, including its type name. */
export function cardSearchText(card: Card): string {
  return fold([CARD_KIND_LABELS[cardKind(card)], ...strings(card, [])].join('\n'));
}

/** True when every word of `query` appears somewhere on the card. An empty query matches everything. */
export function cardMatches(card: Card, query: string): boolean {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = cardSearchText(card);
  return words.every((w) => text.includes(w));
}

export interface SearchHit {
  deckId: string;
  deckTitle: string;
  card: Card;
}

/** Cards from all decks that match, in deck order. */
export function searchLibrary(lib: Library, query: string, limit = 50): SearchHit[] {
  const hits: SearchHit[] = [];
  if (!fold(query).trim()) return hits;
  for (const d of lib.decks)
    for (const card of d.cards)
      if (cardMatches(card, query)) {
        hits.push({ deckId: d.id, deckTitle: d.title, card });
        if (hits.length >= limit) return hits;
      }
  return hits;
}
