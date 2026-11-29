// ---- Deck / card model. This is exactly what lives in the JSON files. ----

/**
 * What a card is called in the app. The same as its type, except that a cloze card with a word
 * bank is shown as a type of its own ('bank'). It is still stored as cloze + `wordBank`, so deck
 * files and backups stay readable by older versions.
 */
export type CardKind = CardType | 'bank';

export type CardType =
  | 'flashcard'
  | 'mcq'
  | 'match'
  | 'cloze'
  | 'order'
  | 'categorize'
  | 'spot'
  | 'dictation'
  | 'vocab'
  | 'sequence'
  | 'table';

interface BaseCard {
  id: string;
  type: CardType;
  tags?: string[];
  hint?: string;
  /**
   * Picture shown with the question / instruction. In the library: `img:<id>`, pointing into `Library.images`.
   * In deck files: a data URL or an https link.
   */
  image?: string;
  /** Picture shown with the hint. */
  hintImage?: string;
  /**
   * A recording or clip played with the question (e.g. a native speaker). Stored like a picture:
   * `img:<id>` in the library (the clip lives in `Library.images`), a data URL or https link in deck files.
   */
  audio?: string;
  /** Shown after answering (grammar rule, mnemonic, ...). */
  explanation?: string;
  /** Epoch ms of the last edit in the card editor. Used to merge backups; missing = unknown (older cards). */
  updatedAt?: number;
  /** Seconds this question gets in a quiz timed per card. Missing = the default from Settings. Study (review) has no clock. */
  time?: number;
}

/** Classic two-sided card, self-graded. */
export interface FlashcardCard extends BaseCard {
  type: 'flashcard';
  front: string;
  back: string;
  example?: string;
}

/** Multiple choice. `answer` holds indexes into `options`; more than one = "select all that apply". */
export interface McqCard extends BaseCard {
  type: 'mcq';
  prompt: string;
  options: string[];
  answer: number[];
  /** Default true. Set false for fixed orders such as der / die / das. */
  shuffle?: boolean;
}

/** Match the following. The right-hand column is shuffled at study time. */
export interface MatchCard extends BaseCard {
  type: 'match';
  prompt?: string;
  pairs: { left: string; right: string }[];
}

/**
 * Complete the sentence. Blanks use {{answer}}, alternatives with |, an inline hint with ::
 * e.g. "Das Wetter ist {{schön|gut::adjective}}."
 */
export interface ClozeCard extends BaseCard {
  type: 'cloze';
  text: string;
  translation?: string;
  caseSensitive?: boolean;
  /** Pick answers from a word bank (tap or drag) instead of typing. */
  wordBank?: boolean;
  /** Extra wrong words for the word bank. */
  distractors?: string[];
}

/** Sort items into groups, e.g. der / die / das. */
export interface CategorizeCard extends BaseCard {
  type: 'categorize';
  prompt?: string;
  groups: { name: string; items: string[] }[];
}

/**
 * Find the mistake. Wrong words are marked [[wrong|correction]]:
 * "Ich [[habe|bin]] gestern nach Berlin gefahren."
 */
export interface SpotCard extends BaseCard {
  type: 'spot';
  prompt?: string;
  text: string;
  translation?: string;
}

/** Listen to the sentence (text-to-speech) and type it. */
export interface DictationCard extends BaseCard {
  type: 'dictation';
  text: string;
  translation?: string;
  caseSensitive?: boolean;
}

/**
 * One vocabulary entry that the app turns into several questions:
 * German → English, English → German, article, plural, meaning (multiple choice).
 */
export interface VocabCard extends BaseCard {
  type: 'vocab';
  word: string;
  article?: 'der' | 'die' | 'das';
  plural?: string;
  meaning: string;
  example?: string;
}

/** Put the words in the right order. `tokens` is the correct order; `accept` lists other valid sentences. */
export interface OrderCard extends BaseCard {
  type: 'order';
  prompt?: string;
  tokens: string[];
  accept?: string[];
  translation?: string;
}

/** Drag the lines into the right order (steps, dialogue lines, days of the week). `items` is the correct order. */
export interface SequenceCard extends BaseCard {
  type: 'sequence';
  prompt?: string;
  items: string[];
}

/**
 * Fill the table by dragging words into the cells, e.g. a conjugation table.
 * `columns` are the headers; the first cell of each row is its label and is shown, the other cells are blanks.
 */
export interface TableCard extends BaseCard {
  type: 'table';
  prompt?: string;
  columns: string[];
  rows: string[][];
  /** Extra wrong words for the word bank. */
  distractors?: string[];
}

export type Card =
  | FlashcardCard
  | McqCard
  | MatchCard
  | ClozeCard
  | OrderCard
  | CategorizeCard
  | SpotCard
  | DictationCard
  | VocabCard
  | SequenceCard
  | TableCard;

/** Cards that can be shown directly. Vocab entries are expanded into these first. */
export type StudyCard = Exclude<Card, VocabCard>;

/** One question in a study session. `key` is the card id, or `cardId#variant` for generated questions. */
export interface StudyItem {
  key: string;
  sourceId: string;
  variant?: string;
  card: StudyCard;
}

export interface Deck {
  id: string;
  title: string;
  description?: string;
  /** BCP-47 language codes, e.g. { target: 'de', native: 'en' }. */
  language: { target: string; native: string };
  tags?: string[];
  cards: Card[];
  /** Saved timed quizzes (tests) for this deck. */
  quizzes?: QuizPreset[];
}

/** A timed quiz set up for a deck, so the same test can be taken again or shared with the deck file. */
export interface QuizPreset {
  id: string;
  title: string;
  /** How many questions to draw. 0 = all matching questions. */
  questions: number;
  /** Time for the whole quiz in seconds. 0 = no overall limit. */
  timeLimit: number;
  /** Seconds per question (same for all); when it runs out the question counts as missed. 0 = no limit. */
  perQuestion: number;
  /** Each question gets its card's own `time` (or the default from Settings) instead of `perQuestion`. */
  cardTimes?: boolean;
  /** Only use these card types (empty / missing = all). */
  types?: CardKind[];
  /** Only use cards with at least one of these tags (empty / missing = all). */
  tags?: string[];
}

/**
 * A quiz that is not tied to one deck: it uses hand-picked cards from any decks in the library.
 * Picks point at cards by deck and card id; cards that were deleted since are skipped.
 */
export interface CustomQuiz extends QuizPreset {
  picks: { deckId: string; cardId: string }[];
}

export type ThemeId =
  | 'auto' | 'light' | 'dark' | 'sepia' | 'ocean' | 'forest' | 'midnight' | 'contrast'
  | 'sky' | 'rose' | 'lavender' | 'sunset' | 'arctic' | 'coffee';

/** How the app looks. Stored with the library so a backup restores it. */
export interface Appearance {
  theme: ThemeId;
  font: 'sans' | 'serif' | 'wide' | 'mono' | 'rounded' | 'clear' | 'elegant' | 'playful';
  size: 's' | 'm' | 'l' | 'xl';
  /** Where questions sit while studying: middle of the screen, top with centred text, or top left. */
  layout: 'top-center' | 'left';
  cards: 'raised' | 'flat' | 'outlined';
}

/** One finished timed quiz. `deckId` is CUSTOM_QUIZ_OWNER for custom quizzes. */
export interface QuizAttempt {
  deckId: string;
  quizId: string;
  /** Epoch ms when it finished. */
  at: number;
  correct: number;
  total: number;
  /** Seconds taken. */
  seconds: number;
}

/** One exported deck file (*.quizzo.json). */
export interface DeckFile {
  format: 'quizzo-deck';
  version: 1;
  deck: Deck;
}

// ---- Learning progress. Kept apart from decks so deck files stay clean to share. ----

export type Grade = 'again' | 'hard' | 'good' | 'easy';

export interface CardProgress {
  reps: number;
  lapses: number;
  ease: number;
  /** Days. */
  interval: number;
  /** Epoch ms when the card is next due. */
  due: number;
  last: number;
}

export interface Library {
  format: 'quizzo-library';
  version: 1;
  decks: Deck[];
  /** Keyed by `${deckId}:${cardId}`. */
  progress: Record<string, CardProgress>;
  /** Built-in deck ids this library has already received (so deleted ones aren't re-added). */
  seeded?: string[];
  /** Results of timed quizzes, newest last. */
  attempts?: QuizAttempt[];
  /** Quizzes with hand-picked questions from any deck. */
  customQuizzes?: CustomQuiz[];
  appearance?: Appearance;
  settings?: Settings;
  /**
   * Card pictures, stored once each, keyed by a fingerprint of the picture (cards refer to `img:<id>`).
   * The same picture always gets the same id, so it is never stored or uploaded twice.
   */
  images?: Record<string, string>;
  /**
   * When decks and cards were deleted, keyed `deckId` or `deckId:cardId` (epoch ms), so merging a backup
   * doesn't bring them back.
   */
  deleted?: Record<string, number>;
  /** Set in backups only: when (epoch ms) and on which device the backup was made. */
  backedUpAt?: number;
  backedUpFrom?: string;
  /** This device's Google Sheet backup connection. Left out of backups; kept when restoring. */
  cloud?: CloudSettings;
}

/** App-wide preferences (besides appearance). Stored with the library so a backup restores them. */
export interface Settings {
  /** Seconds per question in quizzes timed per card, for cards that don't set their own `time`. */
  questionTime: number;
}

export interface CloudSettings {
  /** Web app URL of the Apps Script in the user's Sheet (…/exec). Empty until connected. */
  url: string;
  /** Shared secret; the script in the Sheet only answers requests that carry it. */
  key: string;
  /** Back up by itself shortly after changes. */
  auto?: boolean;
  /** Name shown next to backups made from this device. */
  device?: string;
  /** Epoch ms of this device's last successful backup. */
  lastBackupAt?: number;
  /** Fingerprint of what was last backed up or restored, so unchanged libraries aren't uploaded again. */
  lastHash?: string;
}

export interface AnswerResult {
  correct: boolean;
  grade: Grade;
}
