// Workouts imported from Zoned: grouping the steps back into repeats, times, and
// what the Zoned file name tells us (the workout's code → its type and web page).

import type { WorkoutStep } from '../model/plan';
import type { RunType } from '../model/run';

/** A step, or a block of steps done `count` times with `between` in between (not after the last). */
export type WorkoutItem = WorkoutStep | WorkoutRepeat;
export interface WorkoutRepeat {
  count: number;
  steps: WorkoutItem[];
  between: WorkoutItem[];
}

export const isRepeat = (x: WorkoutItem): x is WorkoutRepeat => 'count' in x;

const same = (a: WorkoutItem[], b: WorkoutItem[]) => a.length === b.length && JSON.stringify(a) === JSON.stringify(b);

/** One pass: finds the longest run of a repeating block (up to 4 steps, with up to 2 steps between). */
function groupOnce(items: WorkoutItem[]): WorkoutItem[] {
  const out: WorkoutItem[] = [];
  let i = 0;
  while (i < items.length) {
    let best: { len: number; gap: number; count: number; covered: number } | undefined;
    for (let len = 1; len <= 4; len++) {
      for (let gap = 0; gap <= 2; gap++) {
        const block = items.slice(i, i + len);
        const between = items.slice(i + len, i + len + gap);
        if (block.length < len || between.length < gap) continue;
        let count = 1;
        let end = i + len; // just after the last repeat found so far
        for (;;) {
          if (gap && !same(items.slice(end, end + gap), between)) break;
          if (!same(items.slice(end + gap, end + gap + len), block)) break;
          count++;
          end += gap + len;
        }
        if (count >= 2 && (!best || end - i > best.covered)) best = { len, gap, count, covered: end - i };
      }
    }
    if (best) {
      out.push({ count: best.count, steps: items.slice(i, i + best.len), between: items.slice(i + best.len, i + best.len + best.gap) });
      i += best.covered;
    } else {
      out.push(items[i]);
      i++;
    }
  }
  return out;
}

/**
 * Zoned's file writes every repeat out (12 × 30 s fast / 30 s jog = 23 steps).
 * This groups them back: "12× 30 s fast, 30 s jog between". A second pass finds sets of repeats
 * ("2 × (12× …), 3 min jog between").
 */
export function groupSteps(steps: WorkoutStep[]): WorkoutItem[] {
  return groupOnce(groupOnce(steps));
}

/** The whole workout in seconds. */
export const workoutSeconds = (steps: WorkoutStep[]) => steps.reduce((sum, s) => sum + s.seconds, 0);

/** "30 s", "15 min", "1:30". */
export function stepTime(seconds: number): string {
  if (seconds < 60) return `${seconds} s`;
  if (seconds % 60 === 0) return `${seconds / 60} min`;
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** Zoned's workout codes start with their kind: VMA-001, TMP-004, LR-002… */
const TYPE_FOR_CODE: Record<string, RunType | undefined> = {
  END: 'Easy',
  REC: 'Easy',
  LR: 'Long',
  SL: 'Long',
  TMP: 'Tempo',
  THR: 'Tempo',
  RP: 'Tempo',
  VMA: 'Intervals',
  FAR: 'Intervals',
  HIL: 'Intervals',
  SWM: 'Swim',
};

/**
 * Zoned names its file after the workout's code ("VMA-001.fit"). From it: the type, the workout's
 * page on zoned.run, and whether it's a bike workout (CYC-…), which we don't plan.
 */
export function zonedCode(fileName: string): { code?: string; type?: RunType; link?: string; bike: boolean } {
  const m = /\b([A-Z]{2,3})-(\d{3})\b/.exec(fileName);
  if (!m) return { bike: false };
  const code = `${m[1]}-${m[2]}`;
  return { code, type: TYPE_FOR_CODE[m[1]], link: `https://zoned.run/workout/${code}`, bike: m[1] === 'CYC' };
}
