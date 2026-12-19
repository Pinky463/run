// Workouts: blocks (3 min hard, 400 m easy…) and repeat boxes ("6×" around some blocks).
// - grouping Zoned's written-out steps back into repeats,
// - totals and texts ("53 min", "400 m"),
// - the edits the workout builder in the plan form makes (all pure: they return a new list),
// - what a Zoned file name tells us (the workout's code → its type and web page).
//
// A block or box is found by its "path": "2" = the third item at the top, "2.s0" = the first
// block inside that repeat box, "2.b0" = the first "between" block of that box, "2.s1.s0" = a
// block in a box in a box.

import type { PlanWorkout, WorkoutItem, WorkoutRepeat, WorkoutStep } from '../model/plan';
import type { RunType } from '../model/run';

export type { WorkoutItem, WorkoutRepeat };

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

/** The blocks of a workout, also for the old shape (a flat list of steps). */
export const workoutItems = (w: PlanWorkout | undefined): WorkoutItem[] => w?.items ?? (w?.steps ? groupSteps(w.steps) : []);

/** Every block in order, with the repeats written out (for totals and the bars on the ticket). */
export function flatSteps(items: WorkoutItem[]): WorkoutStep[] {
  const out: WorkoutStep[] = [];
  for (const it of items) {
    if (!isRepeat(it)) out.push(it);
    else
      for (let i = 0; i < it.count; i++) {
        out.push(...flatSteps(it.steps));
        if (i < it.count - 1) out.push(...flatSteps(it.between));
      }
  }
  return out;
}

/** Seconds of all timed blocks (blocks with a distance don't count here). */
export const workoutSeconds = (steps: WorkoutStep[]) => steps.reduce((sum, s) => sum + (s.metres ? 0 : s.seconds), 0);

/** Metres of all blocks with a distance. */
export const workoutMetres = (steps: WorkoutStep[]) => steps.reduce((sum, s) => sum + (s.metres ?? 0), 0);

/** "30 s", "15 min", "1:30". */
export function stepTime(seconds: number): string {
  if (seconds < 60) return `${seconds} s`;
  if (seconds % 60 === 0) return `${seconds / 60} min`;
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** "400 m", "1.5 km". */
export const stepDistance = (m: number) => (m < 1000 ? `${m} m` : `${+(m / 1000).toFixed(2)} km`);

/** How much of a block: "3 min" or "400 m". */
export const stepAmount = (s: WorkoutStep) => (s.metres ? stepDistance(s.metres) : stepTime(s.seconds));

/** The whole workout: "53 min", "4.8 km" or "38 min + 2.4 km". */
export function workoutTotal(items: WorkoutItem[]): string {
  const steps = flatSteps(items);
  const sec = workoutSeconds(steps);
  const m = workoutMetres(steps);
  const min = Math.round(sec / 60);
  // 45 → "45 min", 60 → "1h", 90 → "1h 30" (like minutesText in ui/format.ts)
  const time = min < 60 ? `${min} min` : min % 60 ? `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, '0')}` : `${min / 60}h`;
  const parts = [sec ? time : '', m ? stepDistance(m) : ''].filter(Boolean);
  return parts.join(' + ') || '0 min';
}

/** For drawing only: a block's length in seconds, guessing 6 min/km for a distance. */
export const drawSeconds = (s: WorkoutStep) => (s.metres ? s.metres * 0.36 : s.seconds);

export const KIND_LABEL: Record<WorkoutStep['kind'], string> = { warmup: 'Warm-up', active: 'Hard', rest: 'Easy', cooldown: 'Cool-down' };

/** What a block is called: its own name, or its kind. */
export const stepName = (s: WorkoutStep) => s.name.trim() || KIND_LABEL[s.kind];

/** A new workout to start from: warm-up, one hard and one easy block, cool-down. Then Select → Repeat. */
export const starterWorkout = (): WorkoutItem[] => [
  { name: '', seconds: 600, zone: 2, kind: 'warmup' },
  { name: '', seconds: 180, zone: 4, kind: 'active' },
  { name: '', seconds: 120, zone: 1, kind: 'rest' },
  { name: '', seconds: 600, zone: 1, kind: 'cooldown' },
];

/**
 * The next amount when tapping − or +: small steps for short blocks, bigger ones for long blocks
 * (time: 15 s up to 2 min, 1 min up to 20 min, then 5 min; distance: 100 m up to 1 km, 250 m up to 5 km, then 500 m).
 * Going down uses the step of the size you go down into, so 2 min − = 1:45 and 20 min − = 19 min.
 */
export function nextSeconds(sec: number, dir: 1 | -1): number {
  const size = dir > 0 ? sec : sec - 1;
  const step = size < 120 ? 15 : size < 1200 ? 60 : 300;
  return Math.max(15, sec + dir * step);
}
export function nextMetres(m: number, dir: 1 | -1): number {
  const size = dir > 0 ? m : m - 1;
  const step = size < 1000 ? 100 : size < 5000 ? 250 : 500;
  return Math.max(100, m + dir * step);
}

// ---- edits (each returns a new list; the old one is left alone) ----

/** The list an item sits in, and its index there. */
function locate(items: WorkoutItem[], path: string): { list: WorkoutItem[]; index: number } {
  const parts = path.split('.');
  let list = items;
  let index = Number(parts[0]);
  for (const part of parts.slice(1)) {
    const rep = list[index] as WorkoutRepeat;
    list = part[0] === 'b' ? rep.between : rep.steps;
    index = Number(part.slice(1));
  }
  return { list, index };
}

const copy = (items: WorkoutItem[]) => structuredClone(items);

/** The block or box at `path`, if there is one. */
export function itemAt(items: WorkoutItem[], path: string): WorkoutItem | undefined {
  try {
    const { list, index } = locate(items, path);
    return list[index];
  } catch {
    return undefined;
  }
}

/** Changes a block. */
export function updateStep(items: WorkoutItem[], path: string, change: Partial<WorkoutStep>): WorkoutItem[] {
  const next = copy(items);
  const { list, index } = locate(next, path);
  const step = { ...(list[index] as WorkoutStep), ...change };
  if (step.metres === undefined || step.metres === 0) delete step.metres;
  if (step.zone === undefined) delete step.zone;
  list[index] = step;
  return next;
}

/** Removes a block or box; a repeat box left empty goes too. */
export function removeAt(items: WorkoutItem[], path: string): WorkoutItem[] {
  let next = copy(items);
  const { list, index } = locate(next, path);
  list.splice(index, 1);
  const parent = path.split('.').slice(0, -1).join('.');
  const box = parent ? (itemAt(next, parent) as WorkoutRepeat) : undefined;
  if (box && !box.steps.length) next = removeAt(next, parent);
  return next;
}

/** Moves a block one place up (-1) or down (1) in its list. Returns the new list and its new path. */
export function moveAt(items: WorkoutItem[], path: string, dir: 1 | -1): { items: WorkoutItem[]; path: string } {
  const next = copy(items);
  const { list, index } = locate(next, path);
  const to = index + dir;
  if (to < 0 || to >= list.length) return { items, path };
  [list[index], list[to]] = [list[to], list[index]];
  const parts = path.split('.');
  const last = parts.pop()!;
  parts.push(parts.length ? last[0] + to : String(to));
  return { items: next, path: parts.join('.') };
}

/** Adds a block at the end of the top list (box = '') or of a repeat box. Returns its path. */
export function addStep(items: WorkoutItem[], box: string, step: WorkoutStep): { items: WorkoutItem[]; path: string } {
  const next = copy(items);
  if (!box) {
    next.push(step);
    return { items: next, path: String(next.length - 1) };
  }
  const rep = itemAt(next, box) as WorkoutRepeat;
  rep.steps.push(step);
  return { items: next, path: `${box}.s${rep.steps.length - 1}` };
}

/** Puts the top-level items from the first to the last of `indexes` into a repeat box. */
export function groupTop(items: WorkoutItem[], indexes: number[], count: number): WorkoutItem[] {
  if (!indexes.length) return items;
  const from = Math.min(...indexes);
  const to = Math.max(...indexes);
  const next = copy(items);
  const steps = next.splice(from, to - from + 1);
  next.splice(from, 0, { count, steps, between: [] });
  return next;
}

/** Takes a repeat box apart: its blocks stay, once. */
export function ungroup(items: WorkoutItem[], path: string): WorkoutItem[] {
  const next = copy(items);
  const { list, index } = locate(next, path);
  const rep = list[index] as WorkoutRepeat;
  list.splice(index, 1, ...rep.steps, ...rep.between);
  return next;
}

/** Changes how often a box repeats (2–99). */
export function setCount(items: WorkoutItem[], path: string, count: number): WorkoutItem[] {
  const next = copy(items);
  const { list, index } = locate(next, path);
  (list[index] as WorkoutRepeat).count = Math.min(99, Math.max(2, count));
  return next;
}

// ---- Zoned file names ----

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
  const m = /\b([A-Za-z]{2,3})-(\d{3})\b/.exec(fileName);
  if (!m) return { bike: false };
  const kind = m[1].toUpperCase();
  const code = `${kind}-${m[2]}`;
  return { code, type: TYPE_FOR_CODE[kind], link: `https://zoned.run/workout/${code}`, bike: kind === 'CYC' };
}

/** The code back from a Zoned link ("https://zoned.run/workout/VMA-001" → "VMA-001"), for the code field. */
export const codeFromLink = (link: string | undefined) => (link ? zonedCode(link).code ?? '' : '');
