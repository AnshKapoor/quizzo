import { useMemo, useState, type CSSProperties } from 'react';
import type { OrderCard } from '../../types';
import { sameSentence, wordPlacement } from '../../lib/answer';
import { shuffleIndexes } from '../../lib/util';
import { speak, wordsMuted } from '../../lib/speech';
import { WordSoundToggle } from '../WordSoundToggle';
import { CardAction, CheckButton, Explanation, Feedback, SpeakButton } from '../common';
import { useDragDrop } from '../useDragDrop';
import { useFlip } from '../useFlip';
import type { CardViewProps } from './CardView';

export function OrderView({ card, lang, onAnswer }: CardViewProps<OrderCard>) {
  const pool = useMemo(() => shuffleIndexes(card.tokens.length), [card]);
  const [built, setBuilt] = useState<number[]>([]);
  const [result, setResult] = useState<boolean | null>(null);
  const solution = card.tokens.join(' ');
  /** The correctly written sentence to show after checking (the matched one, if the attempt was right). */
  const [shown, setShown] = useState(solution);

  const check = () => {
    const attemptWords = built.map((i) => card.tokens[i]);
    const attempt = attemptWords.join(' ');
    const options = [solution, ...(card.accept ?? [])];
    const match = options.find((s) => sameSentence(s, attempt));
    setResult(!!match);
    // Show the sentence the attempt came closest to, so the marked words below make sense.
    const hits = (s: string) => wordPlacement(s, attemptWords).filter(Boolean).length;
    setShown(match ?? options.reduce((best, s) => (hits(s) > hits(best) ? s : best), solution));
    onAnswer({ correct: !!match, grade: match ? 'good' : 'again' });
  };

  const locked = result !== null;
  /** After checking: is each word of the learner's sentence in the right place? */
  const placed = locked
    ? wordPlacement(
        shown,
        built.map((i) => card.tokens[i]),
      )
    : [];
  // Words glide between the pool and the sentence.
  const flip = useFlip<HTMLDivElement>([built, locked]);
  /** Reads a word aloud when it is placed, like Duolingo (nothing on devices without speech). */
  const say = (i: number) => !wordsMuted() && speak(card.tokens[i].replace(/^[\s.,;:!?«»„“”"'()]+|[\s.,;:!?«»„“”"'()]+$/g, ''), lang, 0.85);

  // Drag a word into the sentence (onto a word = insert before it), within it, or back to the pool.
  const startDrag = useDragDrop<number>((tok, zone) => {
    if (locked) return;
    flip.skipNext(tok); // already where it was dropped
    if (zone !== 'pool') say(tok);
    setBuilt((b) => {
      const rest = b.filter((i) => i !== tok);
      if (zone === 'pool') return rest;
      if (zone === 'line') return [...rest, tok];
      const target = b[Number(zone.slice(2))];
      if (target === undefined || target === tok) return b;
      rest.splice(rest.indexOf(target), 0, tok);
      return rest;
    });
  });

  return (
    <div className="card-body" ref={flip.ref}>
      <div className="prompt">
        {card.prompt || 'Put the words in order'} <WordSoundToggle />
      </div>
      {card.translation && <div className="sub translation">{card.translation}</div>}
      <div data-drop="line" className={`order-line dropzone ${locked ? (result ? 'correct' : 'wrong') : ''}`}>
        {built.length === 0 && <span className="placeholder">Tap or drag the words below…</span>}
        {built.map((i, k) => (
          <button
            key={i}
            type="button"
            data-flip={i}
            data-drop={`w:${k}`}
            style={{ '--i': k } as CSSProperties}
            className={`token draggable${locked ? (placed[k] ? ' placed-ok' : ' placed-bad') : ''}`}
            disabled={locked}
            onPointerDown={(e) => startDrag(e, i)}
            onClick={() => setBuilt((b) => b.filter((_, j) => j !== k))}
          >
            {card.tokens[i]}
          </button>
        ))}
      </div>
      {/* Hidden once checked: every word is in the sentence, and the empty pool would leave a gap. */}
      {!locked && (
      <div data-drop="pool" className="order-pool">
        {pool.map((i, idx) => (
          <button
            key={i}
            type="button"
            data-flip={i}
            style={{ '--i': idx } as CSSProperties}
            className={`token draggable ${built.includes(i) ? 'used' : ''}`}
            disabled={locked || built.includes(i)}
            onPointerDown={(e) => startDrag(e, i)}
            onClick={() => {
              say(i);
              setBuilt((b) => [...b, i]);
            }}
          >
            {card.tokens[i]}
          </button>
        ))}
      </div>
      )}
      {!locked && (
        <CheckButton disabled={built.length !== card.tokens.length} onClick={check} />
      )}
      {locked && (
        <Feedback correct={!!result}>
          {!result && <span> Misplaced words are marked above.</span>}
        </Feedback>
      )}
      {locked && (
        <CardAction>
          <div className="example">
            {!result && <strong>Correct: </strong>}
            {shown} <SpeakButton text={shown} lang={lang} />
          </div>
        </CardAction>
      )}
      {locked && <Explanation text={card.explanation} />}
    </div>
  );
}
