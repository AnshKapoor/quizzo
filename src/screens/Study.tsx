import { useEffect, useState } from 'react';
import type { AnswerResult, Card, Deck, Grade, Library, StudyItem } from '../types';
import { buildQueue } from '../lib/library';
import { VARIANT_LABELS } from '../lib/vocab';
import { DEFAULT_QUESTION_TIME, runningOut, URGENT_QUESTION_SECONDS } from '../lib/quiz';
import { CardView } from '../components/cards/CardView';
import { ActionSlotContext } from '../components/common';
import { MusicButton, useQuizMusic } from '../components/MusicButton';
import { defaultGrade, GradePicker } from '../components/GradePicker';
import { CardEditOverlay, refreshItems } from '../components/CardEditOverlay';

interface Props {
  deck: Deck;
  library: Library;
  mode: 'review' | 'quiz';
  /** Quiz mode: seconds per question for cards without their own time. Review has no clock. */
  defaultTime?: number;
  /** `itemKey` is the card id, or `cardId#variant` for generated vocabulary questions. */
  onRecord: (itemKey: string, grade: Grade) => void;
  /** Saves an edited card back to the deck. */
  onSaveCard: (card: Card) => void;
  onExit: () => void;
}

export function Study({ deck, library, mode, defaultTime = DEFAULT_QUESTION_TIME, onRecord, onSaveCard, onExit }: Props) {
  // Snapshot the queue once; recording answers must not reshuffle it mid-session.
  const [queue, setQueue] = useState<StudyItem[]>(() => buildQueue(deck, library, mode));
  const [pos, setPos] = useState(0);
  const [result, setResult] = useState<AnswerResult | null>(null);
  const [score, setScore] = useState({ correct: 0, answered: 0 });
  const [requeued, setRequeued] = useState<Set<string>>(new Set());
  const [round, setRound] = useState(0);
  const [timedOut, setTimedOut] = useState(0);
  /** Quiz mode: the current question's clock ran out before it was answered. */
  const [missed, setMissed] = useState(false);
  /** Seconds the current question took, once it is answered or out of time (freezes its clock). */
  const [used, setUsed] = useState(0);
  /** Quiz mode: the mark the current question will get; the learner can change it until they move on. */
  const [pending, setPending] = useState<Grade | null>(null);
  const [questionAt, setQuestionAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());

  /** The bottom bar's slot for the card's Check button and result. */
  const [slot, setSlot] = useState<HTMLElement | null>(null);

  /** The card being edited on the spot, once its question is answered. */
  const [editing, setEditing] = useState<Card | null>(null);

  const item = queue[pos];
  const finished = pos >= queue.length;

  // Quiz mode: every question has its own clock (the card's time, or the default from Settings).
  const limit = mode === 'quiz' && item && !finished ? (item.card.time && item.card.time > 0 ? item.card.time : defaultTime) : 0;
  /** Answered or out of time: the question waits for Next. */
  const settled = !!result || missed;
  const questionLeft = limit && !settled ? (questionAt + limit * 1000 - now) / 1000 : null;
  /** What the question's clock shows: the time left, frozen once answered. */
  const clockLeft = questionLeft ?? Math.max(0, limit - used);
  // Background music plays in quiz mode while questions are on screen, and turns urgent when the clock is nearly out.
  const music = useQuizMusic(mode === 'quiz' && !finished, runningOut(questionLeft, limit, URGENT_QUESTION_SECONDS));

  const answer = (r: AnswerResult) => {
    if (settled) return;
    setResult(r);
    setUsed((Date.now() - questionAt) / 1000);
    // A quiz saves the mark when the learner moves on, so they can change it first.
    // Flashcards are marked by the learner on the card itself.
    if (mode === 'quiz') setPending(item.card.type === 'flashcard' ? r.grade : defaultGrade(r.correct));
    else onRecord(item.key, r.grade);
    setScore((s) => ({ correct: s.correct + (r.correct ? 1 : 0), answered: s.answered + 1 }));
    // In review mode, missed questions come back once at the end of the session.
    if (mode === 'review' && !r.correct && !requeued.has(item.key)) {
      setRequeued((s) => new Set(s).add(item.key));
      setQueue((q) => [...q, item]);
    }
  };

  /** Saves the current question's mark for repetition. Call once, when leaving the question. */
  const commit = () => {
    if (pending) onRecord(item.key, pending);
    setPending(null);
  };

  const exit = () => {
    commit();
    onExit();
  };

  const next = () => {
    commit();
    setResult(null);
    setMissed(false);
    setPos((p) => p + 1);
    setQuestionAt(Date.now());
    setNow(Date.now());
  };

  useEffect(() => {
    if (!limit || result) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [limit, settled, pos, round]);

  // Out of time: the question counts as missed and stays on screen, marked Again unless the learner changes it.
  useEffect(() => {
    if (questionLeft === null || questionLeft > 0) return;
    setScore((s) => ({ ...s, answered: s.answered + 1 }));
    setTimedOut((n) => n + 1);
    setMissed(true);
    setUsed(limit);
    setPending(defaultGrade(false));
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (editing) return;
      if (e.key === 'Enter' && settled && !finished) {
        e.preventDefault();
        next();
      } else if (e.key === 'Escape') exit();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const sourceCard = item && deck.cards.find((c) => c.id === item.sourceId);

  const saveEdit = (card: Card) => {
    onSaveCard(card);
    setQueue((q) => refreshItems(q, card, deck, pos + 1));
    setEditing(null);
  };

  const restart = () => {
    setQueue(buildQueue(deck, library, mode));
    setPos(0);
    setResult(null);
    setMissed(false);
    setPending(null);
    setScore({ correct: 0, answered: 0 });
    setRequeued(new Set());
    setTimedOut(0);
    setRound((r) => r + 1);
    setQuestionAt(Date.now());
    setNow(Date.now());
  };

  return (
    <div className="screen study">
      <header className="bar">
        <button type="button" className="ghost back" onClick={exit}>
          ← {deck.title}
        </button>
        <span className="mode-pill">{mode === 'review' ? 'Review' : '⏱ Quiz'}</span>
        {mode === 'quiz' && !finished && <MusicButton {...music} />}
        <span className="counter">{Math.min(pos + 1, queue.length)} / {queue.length}</span>
        {settled && !finished && sourceCard && (
          <button
            type="button"
            className="bar-btn edit-btn"
            title="Edit this card"
            aria-label="Edit this card"
            onClick={() => setEditing(sourceCard)}
          >
            <span aria-hidden="true">✎</span>
            <span className="label">Edit</span>
          </button>
        )}
      </header>
      <div className="progress">
        <div style={{ width: `${queue.length ? (pos / queue.length) * 100 : 100}%` }} />
      </div>

      <div className="stage">
        {queue.length === 0 ? (
          <div className="empty">
            <h2>Nothing due 🎉</h2>
            <p>You've reviewed everything for now. Try a quiz, or add more cards.</p>
            <button type="button" className="primary" onClick={onExit}>
              Back
            </button>
          </div>
        ) : finished ? (
          <div className="empty">
            <h2>{mode === 'quiz' ? 'Quiz finished' : 'Session done'}</h2>
            <p className="score">
              {score.correct} / {score.answered} correct
              {score.answered > 0 && <> · {Math.round((score.correct / score.answered) * 100)}%</>}
            </p>
            {timedOut > 0 && <p className="sub">⏱ {timedOut} ran out of time</p>}
            <div className="row">
              <button type="button" className="primary" onClick={restart}>
                {mode === 'quiz' ? 'New quiz' : 'Continue'}
              </button>
              <button type="button" onClick={onExit}>
                Back to deck
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Stays (stopped) after answering, so the card below does not jump up. */}
            {limit > 0 && (
              <div className={`question-clock ${clockLeft <= Math.min(30, limit / 4) ? 'low' : ''}`}>
                <div style={{ width: `${Math.max(0, clockLeft / limit) * 100}%` }} />
                <span>{Math.max(0, Math.ceil(clockLeft))} s</span>
              </div>
            )}
            <ActionSlotContext.Provider value={slot}>
              {slot && (
                <CardView
                  key={`${round}-${pos}-${item.key}`}
                  card={item.card}
                  label={item.variant ? VARIANT_LABELS[item.variant] : undefined}
                  lang={deck.language.target}
                  onAnswer={answer}
                  autoPlay
                  locked={missed}
                />
              )}
            </ActionSlotContext.Provider>
          </>
        )}
      </div>

      {item && !finished && (
        <footer className={`answer-bar ${result?.correct ? 'ok' : settled ? 'bad' : ''}`}>
          <div className="answer-bar-inner">
            {/* Hidden once time is up, so the card's Check button goes away. */}
            <div ref={setSlot} className="answer-slot" hidden={missed} />
            {missed && (
              <div className="feedback bad" role="status">
                <strong>⏱ Out of time</strong>
              </div>
            )}
            {/* An answered flashcard already shows the mark the learner gave it. */}
            {pending && !(result && item.card.type === 'flashcard') && <GradePicker value={pending} onChange={setPending} />}
            {settled && (
              <button type="button" className="primary next-btn" autoFocus onClick={next}>
                Next <kbd>Enter</kbd>
              </button>
            )}
          </div>
        </footer>
      )}

      {editing && (
        <CardEditOverlay deck={deck} card={editing} defaultTime={defaultTime} onSave={saveEdit} onCancel={() => setEditing(null)} />
      )}
    </div>
  );
}
