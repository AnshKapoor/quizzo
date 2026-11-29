import type { Card, Deck, StudyItem } from '../types';
import { cardKind } from '../lib/cardForm';
import { expandCard } from '../lib/vocab';
import { CardEditor } from '../screens/CardEditor';

interface Props {
  deck: Deck;
  card: Card;
  defaultTime: number;
  onSave: (card: Card) => void;
  onCancel: () => void;
}

/** The card editor on top of a running quiz, so a card can be fixed on the spot without losing the session. */
export function CardEditOverlay({ deck, card, defaultTime, onSave, onCancel }: Props) {
  return (
    <div className="edit-overlay" role="dialog" aria-modal="true" aria-label="Edit card">
      <div className="screen">
        <CardEditor
          deck={deck}
          card={card}
          kind={cardKind(card)}
          defaultTime={defaultTime}
          onCancel={onCancel}
          onSave={(c) => onSave(c)}
        />
      </div>
    </div>
  );
}

/**
 * Replaces the questions of an edited card in a queue, so later appearances show the new text.
 * Only entries from index `from` on: the question on screen keeps the shape it was answered with
 * (its views hold state sized for it, and a card with different words or options would break them).
 */
export function refreshItems<T extends StudyItem>(queue: T[], card: Card, deck: Deck, from: number): T[] {
  const fresh = new Map(expandCard(card, deck).map((it) => [it.key, it]));
  return queue.map((it, i) => {
    const next = i >= from && it.sourceId === card.id ? fresh.get(it.key) : undefined;
    return next ? { ...it, card: next.card } : it;
  });
}
