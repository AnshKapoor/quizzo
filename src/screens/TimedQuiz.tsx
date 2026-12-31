import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { AnswerResult, Card, Deck, Grade, Library, QuizAttempt, QuizPreset } from '../types';
import { progressKey } from '../lib/library';
import { CARD_KIND_LABELS, cardKind, cardSummary } from '../lib/cardForm';
import {
  buildQuizQueue,
  CUSTOM_QUIZ_OWNER,
  formatTime,
  percent,
  questionLimit,
  runningOut,
  URGENT_QUESTION_SECONDS,
  URGENT_QUIZ_SECONDS,
  quizSummary,
  type QuizItem,
} from '../lib/quiz';
import { VARIANT_LABELS } from '../lib/vocab';
import { MusicButton, useQuizMusic } from '../components/MusicButton';
import { CardView } from '../components/cards/CardView';
import { ActionSlotContext } from '../components/common';
import { defaultGrade, GradePicker } from '../components/GradePicker';
import { CardEditOverlay, refreshItems } from '../components/CardEditOverlay';

interface Props {
  quiz: QuizPreset;
  /** Every question the quiz can draw from (one deck, or picked from several). */
  pool: QuizItem[];
  /** Earlier results of this quiz. */
  history: QuizAttempt[];
  /** Learning progress, so a new run prefers questions that weren't answered recently. */
  progress: Library['progress'];
  /** Label of the back button, e.g. the deck title. */
  backLabel: string;
  /** `deckId` stored with the result (the deck, or CUSTOM_QUIZ_OWNER). */
  ownerId: string;
  /** Seconds per question for cards without their own time, when the quiz is timed per card. */
  defaultTime: number;
  /** Every deck, so a question can be edited in the deck it came from. */
  decks: Deck[];
  onRecord: (deckId: string, itemKey: string, grade: Grade) => void;
  /** Saves an edited card back to its deck. */
  onSaveCard: (deckId: string, card: Card) => void;
  onFinish: (attempt: QuizAttempt) => void;
  onExit: () => void;
}

/** right / wrong = answered; timeout = the question's own clock ran out; unanswered = quiz ended first. */
type Outcome = 'right' | 'wrong' | 'timeout' | 'unanswered';

const OUTCOME_ICON: Record<Outcome, string> = { right: '✓', wrong: '✗', timeout: '⏱', unanswered: '–' };
const OUTCOME_TEXT: Record<Outcome, string> = {
  right: 'Correct',
  wrong: 'Wrong',
  timeout: 'Out of time',
  unanswered: 'Not answered',
};

export function TimedQuiz({ quiz, pool, history, progress, backLabel, ownerId, defaultTime, decks, onRecord, onSaveCard, onFinish, onExit }: Props) {
  const [phase, setPhase] = useState<'ready' | 'running' | 'done'>('ready');
  const [queue, setQueue] = useState<QuizItem[]>([]);
  const [pos, setPos] = useState(0);
  const [result, setResult] = useState<AnswerResult | null>(null);
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
  const [startedAt, setStartedAt] = useState(0);
  const [questionAt, setQuestionAt] = useState(0);
  const [endedAt, setEndedAt] = useState(0);
  const [timeUp, setTimeUp] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [run, setRun] = useState(0);
  /** The current question's own clock ran out before it was answered. */
  const [missed, setMissed] = useState(false);
  /** Seconds the current question took, once it is answered or out of time (freezes its clock). */
  const [used, setUsed] = useState(0);
  /** The mark the current question will get; the learner can change it until they move on. */
  const [pending, setPending] = useState<Grade | null>(null);
  /** The card being edited on the spot (with its deck), once its question is answered or the quiz is over. */
  const [editing, setEditing] = useState<{ deck: Deck; card: Card; since: number } | null>(null);
  const reported = useRef(false);
  /** The bottom bar's slot for the card's Check button and result. */
  const [slot, setSlot] = useState<HTMLElement | null>(null);

  const available = pool.length;
  const best = history.reduce<QuizAttempt | null>(
    (b, a) => (!b || percent(a.correct, a.total) > percent(b.correct, b.total) ? a : b),
    null,
  );

  const totalLeft = quiz.timeLimit ? (startedAt + quiz.timeLimit * 1000 - now) / 1000 : null;
  // Each question's own clock: its card's time, the same for all, or none.
  const limit = phase === 'running' && queue[pos] ? questionLimit(quiz, queue[pos], defaultTime) : 0;
  /** Answered or out of time: the question waits for its mark and Next. */
  const settled = !!result || missed;
  const questionLeft = limit && !settled ? (questionAt + limit * 1000 - now) / 1000 : null;
  /** What the question's clock shows: the time left, frozen once answered. */
  const clockLeft = questionLeft ?? Math.max(0, limit - used);
  // Background music plays while questions are on screen, and turns urgent when a clock is nearly out.
  const music = useQuizMusic(
    phase === 'running',
    runningOut(questionLeft, limit, URGENT_QUESTION_SECONDS) || runningOut(totalLeft, quiz.timeLimit, URGENT_QUIZ_SECONDS),
  );

  const start = () => {
    const q = buildQuizQueue(pool, quiz, (it) => progress[progressKey(it.deckId, it.key)]);
    const t = Date.now();
    setQueue(q);
    setOutcomes(q.map(() => 'unanswered'));
    setPos(0);
    setResult(null);
    setMissed(false);
    setPending(null);
    setStartedAt(t);
    setQuestionAt(t);
    setNow(t);
    setTimeUp(false);
    setRun((r) => r + 1);
    reported.current = false;
    setPhase('running');
  };

  const finish = (byClock: boolean, final: Outcome[] = outcomes) => {
    if (reported.current) return;
    reported.current = true;
    // The clock ticks every 250 ms; don't report more time than the limit allowed.
    const t = byClock && quiz.timeLimit ? startedAt + quiz.timeLimit * 1000 : Date.now();
    setEndedAt(t);
    setTimeUp(byClock);
    setPhase('done');
    onFinish({
      deckId: ownerId,
      quizId: quiz.id,
      at: Date.now(),
      correct: final.filter((o) => o === 'right').length,
      total: final.length,
      seconds: Math.round((t - startedAt) / 1000),
    });
  };

  /** Saves the current question's mark for repetition. Call once, when leaving the question. */
  const commit = () => {
    if (pending) onRecord(queue[pos].deckId, queue[pos].key, pending);
    setPending(null);
  };

  const goTo = (next: number, final: Outcome[]) => {
    commit();
    if (next >= queue.length) return finish(false, final);
    setResult(null);
    setMissed(false);
    setPos(next);
    setQuestionAt(Date.now());
  };

  const answer = (r: AnswerResult) => {
    if (phase !== 'running' || settled) return;
    setResult(r);
    setUsed((Date.now() - questionAt) / 1000);
    // Flashcards are marked by the learner on the card itself.
    setPending(queue[pos].card.type === 'flashcard' ? r.grade : defaultGrade(r.correct));
    setOutcomes((o) => o.map((x, i) => (i === pos ? (r.correct ? 'right' : 'wrong') : x)));
  };

  // Clock: tick while running, then end the quiz or close the question when time runs out.
  useEffect(() => {
    if (phase !== 'running') return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [phase]);

  useEffect(() => {
    // The clocks stand still while a card is being edited.
    if (phase !== 'running' || editing) return;
    if (totalLeft !== null && totalLeft <= 0) {
      commit();
      finish(true);
    } else if (questionLeft !== null && questionLeft <= 0) {
      // Out of time: the question stays on screen, marked Again unless the learner changes it.
      setOutcomes((o) => o.map((x, i) => (i === pos ? 'timeout' : x)));
      setMissed(true);
      setUsed(limit);
      setPending(defaultGrade(false));
    }
  });

  const leave = () => {
    if (phase !== 'running') return onExit();
    if (!confirm('Leave the quiz? This attempt will not be saved.')) return;
    commit();
    onExit();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (editing) return;
      if (e.key === 'Enter' && phase === 'running' && settled) {
        e.preventDefault();
        goTo(pos + 1, outcomes);
      } else if (e.key === 'Escape') leave();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const item = queue[pos];

  const startEdit = (it: QuizItem) => {
    const deck = decks.find((d) => d.id === it.deckId);
    const card = deck?.cards.find((c) => c.id === it.sourceId);
    if (deck && card) setEditing({ deck, card, since: Date.now() });
  };
  const closeEdit = () => {
    // Time spent editing does not count against the quiz or the question.
    if (editing && phase === 'running') {
      const spent = Date.now() - editing.since;
      setStartedAt((t) => t + spent);
      if (!settled) setQuestionAt((t) => t + spent);
    }
    setEditing(null);
  };
  const saveEdit = (card: Card) => {
    if (!editing) return;
    onSaveCard(editing.deck.id, card);
    // While a question is on screen it keeps its old shape; after the quiz the results list shows the new text.
    setQueue((q) => refreshItems(q, card, editing.deck, phase === 'running' ? pos + 1 : 0));
    closeEdit();
  };
  const correct = outcomes.filter((o) => o === 'right').length;
  const low = (s: number | null, limit: number) => s !== null && s <= Math.min(30, limit / 4);

  return (
    <div className="screen study timed">
      <header className="bar">
        <button type="button" className="ghost back" onClick={leave}>
          ← {backLabel}
        </button>
        <span className="mode-pill">⏱ {quiz.title}</span>
        {phase !== 'done' && <MusicButton {...music} />}
        {phase === 'running' && (
          <>
            <span className="counter">
              {pos + 1} / {queue.length}
            </span>
            {totalLeft !== null && (
              <span className={`clock ${low(totalLeft, quiz.timeLimit) ? 'low' : ''}`} role="timer" aria-label="Time left">
                {formatTime(totalLeft)}
              </span>
            )}
          </>
        )}
        {phase === 'running' && settled && item && decks.some((d) => d.id === item.deckId) && (
          <button
            type="button"
            className="bar-btn edit-btn"
            title="Edit this card"
            aria-label="Edit this card"
            onClick={() => startEdit(item)}
          >
            <span aria-hidden="true">✎</span>
            <span className="label">Edit</span>
          </button>
        )}
      </header>
      {phase === 'running' && (
        <div className="progress">
          <div style={{ width: `${(pos / queue.length) * 100}%` }} />
        </div>
      )}

      <div className="stage">
        {phase === 'ready' && (
          <div className="empty quiz-intro">
            <h2>{quiz.title}</h2>
            <p className="score">{quizSummary(quiz, available)}</p>
            {available === 0 ? (
              <p>{ownerId === CUSTOM_QUIZ_OWNER
                  ? 'None of the picked questions exist any more. Edit the quiz to pick new ones.'
                  : "No cards in this deck match this quiz's card types and tags."}</p>
            ) : (
              <ul className="rules">
                {quiz.timeLimit > 0 && <li>The quiz ends when the clock reaches 0:00.</li>}
                {quiz.cardTimes ? (
                  <li>
                    Each question has its own time ({defaultTime} seconds unless the card sets another); after that it
                    counts as missed.
                  </li>
                ) : (
                  quiz.perQuestion > 0 && <li>Each question has {quiz.perQuestion} seconds; after that it counts as missed.</li>
                )}
                <li>Questions you don't answer count as wrong.</li>
              </ul>
            )}
            {best && (
              <p className="sub">
                Best: {best.correct} / {best.total} ({percent(best.correct, best.total)}%) · {history.length} attempt
                {history.length === 1 ? '' : 's'}
              </p>
            )}
            <div className="row">
              <button type="button" className="primary" autoFocus disabled={available === 0} onClick={start}>
                Start
              </button>
              <button type="button" onClick={onExit}>
                Back
              </button>
            </div>
          </div>
        )}

        {phase === 'running' && item && (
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
                  key={`${run}-${pos}`}
                  card={item.card}
                  label={item.variant ? VARIANT_LABELS[item.variant] : undefined}
                  lang={item.lang}
                  onAnswer={answer}
                  autoPlay
                  locked={missed}
                />
              )}
            </ActionSlotContext.Provider>
          </>
        )}

        {phase === 'done' && (
          <div className="quiz-results">
            <div className="empty">
              <h2>{timeUp ? "Time's up!" : 'Quiz finished'}</h2>
              <p className="score">
                {correct} / {queue.length} correct · {percent(correct, queue.length)}%
              </p>
              <p className="sub">Time: {formatTime((endedAt - startedAt) / 1000)}</p>
              <div className="row">
                <button type="button" className="primary" onClick={start}>
                  Try again
                </button>
                <button type="button" onClick={onExit}>
                  {ownerId === CUSTOM_QUIZ_OWNER ? 'Done' : 'Back to deck'}
                </button>
              </div>
            </div>
            <ol className="result-list">
              {queue.map((it, i) => (
                <li key={it.key + i} style={{ '--i': Math.min(i, 12) } as CSSProperties} className={`outcome-${outcomes[i]}`}>
                  <span className="outcome" title={OUTCOME_TEXT[outcomes[i]]} aria-label={OUTCOME_TEXT[outcomes[i]]}>
                    {OUTCOME_ICON[outcomes[i]]}
                  </span>
                  <span className="badge">{it.variant ? VARIANT_LABELS[it.variant] : CARD_KIND_LABELS[cardKind(it.card)]}</span>
                  <span className="summary">{cardSummary(it.card)}</span>
                  <button
                    type="button"
                    className="icon-btn"
                    title="Edit this card"
                    aria-label="Edit this card"
                    onClick={() => startEdit(it)}
                  >
                    ✎
                  </button>
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>

      {phase === 'running' && item && (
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
            {!settled && (
              <button type="button" className="ghost skip-btn" onClick={() => goTo(pos + 1, outcomes)}>
                Skip
              </button>
            )}
            {settled && (
              <button type="button" className="primary next-btn" autoFocus onClick={() => goTo(pos + 1, outcomes)}>
                {pos + 1 >= queue.length ? 'Finish' : 'Next'} <kbd>Enter</kbd>
              </button>
            )}
          </div>
        </footer>
      )}

      {editing && (
        <CardEditOverlay deck={editing.deck} card={editing.card} defaultTime={defaultTime} onSave={saveEdit} onCancel={closeEdit} />
      )}
    </div>
  );
}
