import { useEffect, useRef, type CSSProperties } from 'react';
import type { Grade } from '../types';
import { reducedMotion } from './useFlip';

export const GRADES: { grade: Grade; label: string; key: string }[] = [
  { grade: 'again', label: 'Again', key: '1' },
  { grade: 'hard', label: 'Hard', key: '2' },
  { grade: 'good', label: 'Good', key: '3' },
  { grade: 'easy', label: 'Easy', key: '4' },
];

/** The mark a quiz question gets by default: Again when missed, Easy when right (flashcards keep the learner's own). */
export const defaultGrade = (correct: boolean): Grade => (correct ? 'easy' : 'again');

/**
 * Shown after a quiz question is answered or runs out of time: one mark is already chosen,
 * and the learner can change it (click, or keys 1-4) before moving on.
 */
export function GradePicker({ value, onChange }: { value: Grade; onChange: (g: Grade) => void }) {
  const btns = useRef<Record<string, HTMLButtonElement | null>>({});
  const firstRender = useRef(true);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^(INPUT|TEXTAREA)$/.test((e.target as HTMLElement)?.tagName)) return;
      const g = GRADES.find((x) => x.key === e.key);
      if (g) onChange(g.grade);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    const el = btns.current[value];
    if (!el || reducedMotion() || typeof el.animate !== 'function') return;
    el.animate(
      [
        { transform: 'scale(0.92)' },
        { transform: 'scale(1.06)', offset: 0.55 },
        { transform: 'scale(1)' },
      ],
      { duration: 280, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' },
    );
  }, [value]);

  return (
    <div className="grades grade-picker" role="radiogroup" aria-label="How well did you know it?">
      {GRADES.map((g, i) => (
        <button
          key={g.grade}
          ref={(el) => {
            btns.current[g.grade] = el;
          }}
          type="button"
          role="radio"
          aria-checked={value === g.grade}
          style={{ '--i': i } as CSSProperties}
          className={`grade grade-${g.grade} ${value === g.grade ? 'chosen' : ''}`}
          onClick={() => onChange(g.grade)}
        >
          <span className="grade-label">{g.label}</span>
          <kbd>{g.key}</kbd>
        </button>
      ))}
    </div>
  );
}
