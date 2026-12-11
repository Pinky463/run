// Numbers for the Stats page: totals per year, a grid of days, personal bests.

import { isSwim, type Run, type RunType } from '../model/run';
import { runDate } from '../storage/db';
import { buildProfile, timeAt, type Profile } from './profile';
import { dayKey, startOfWeek } from './weeks';

/** Kilometres and seconds per type (`none` = runs without a type). */
export type TypeKey = RunType | 'none';

export interface YearTotals {
  year: number;
  /** Number of runs. */
  count: number;
  /** Number of swims (since 2026-12-11 swims count in the distance and time too). */
  swims: number;
  /** Swims logged without a distance / without a time: there was more than the totals show. */
  unknownDistance: boolean;
  unknownTime: boolean;
  /** Metres. */
  distance: number;
  /** Seconds (only runs and swims with times count). */
  seconds: number;
  byType: Partial<Record<TypeKey, { distance: number; seconds: number }>>;
}

export function yearTotals(runs: Run[], year: number): YearTotals {
  const out: YearTotals = { year, count: 0, swims: 0, unknownDistance: false, unknownTime: false, distance: 0, seconds: 0, byType: {} };
  for (const r of runs) {
    if (new Date(runDate(r)).getFullYear() !== year) continue;
    const key: TypeKey = r.type ?? 'none';
    const t = (out.byType[key] ??= { distance: 0, seconds: 0 });
    const sec = r.stats.duration ?? 0;
    if (isSwim(r)) {
      out.swims++;
      if (!r.stats.distance) out.unknownDistance = true;
      if (!r.stats.duration) out.unknownTime = true;
    } else out.count++;
    out.distance += r.stats.distance;
    out.seconds += sec;
    t.distance += r.stats.distance;
    t.seconds += sec;
  }
  return out;
}

/**
 * Per month of `year` (12 entries, January first): how much was done per type, in km
 * (`distance`) or hours (`time`), the total, and whether a swim without that number
 * was logged that month (then there was "more, amount unknown").
 */
export function monthTotals(
  runs: Run[],
  year: number,
  metric: 'distance' | 'time',
): { byType: Partial<Record<TypeKey, number>>; total: number; unknown: boolean }[] {
  const months = Array.from({ length: 12 }, () => ({ byType: {} as Partial<Record<TypeKey, number>>, total: 0, unknown: false }));
  for (const r of runs) {
    const d = new Date(runDate(r));
    if (d.getFullYear() !== year) continue;
    const m = months[d.getMonth()];
    const amount = metric === 'time' ? (r.stats.duration ?? 0) / 3600 : r.stats.distance / 1000;
    if (amount > 0) {
      const key: TypeKey = r.type ?? 'none';
      m.byType[key] = (m.byType[key] ?? 0) + amount;
      m.total += amount;
    } else if (isSwim(r)) m.unknown = true;
  }
  return months;
}

export interface DaySquare {
  date: string;
  /** The day has a run (or swim): its type (first one of the day), or null for a run without a type. */
  run?: RunType | null;
  runId?: string;
  future: boolean;
  today: boolean;
}

/** The last `count` weeks (Monday first) as columns of 7 days, oldest week first. */
export function daySquares(runs: Run[], now: number, count = 18): DaySquare[][] {
  const byDay = new Map<string, Run>();
  for (const r of [...runs].sort((a, b) => runDate(a) - runDate(b))) {
    const k = dayKey(runDate(r));
    if (!byDay.has(k)) byDay.set(k, r);
  }
  const today = dayKey(now);
  const monday = startOfWeek(now);
  const weeks: DaySquare[][] = [];
  for (let w = count - 1; w >= 0; w--) {
    const days: DaySquare[] = [];
    for (let i = 0; i < 7; i++) {
      const date = dayKey(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() - 7 * w + i));
      const run = byDay.get(date);
      days.push({ date, run: run ? (run.type ?? null) : undefined, runId: run?.id, future: date > today, today: date === today });
    }
    weeks.push(days);
  }
  return weeks;
}

/**
 * Fastest time (seconds) over `distance` metres anywhere in the run: tries
 * every point as a start and estimates where the distance is reached.
 */
export function bestEffort(profile: Profile, distance: number): number | undefined {
  if (profile.total < distance) return undefined;
  let best = Infinity;
  for (let i = 0; i < profile.d.length && profile.d[i] + distance <= profile.total; i++) {
    const time = timeAt(profile, profile.d[i] + distance) - profile.t[i];
    if (time > 0 && time < best) best = time;
  }
  return best === Infinity ? undefined : best;
}

export const RECORD_DISTANCES = [400, 1000, 5000, 10000, 15000];

export interface PersonalBest {
  distance: number;
  seconds?: number;
  runId?: string;
  date?: number;
  /** The type of the run the best came from (for its colour). */
  type?: RunType;
}

const effortCache = new WeakMap<Run, (number | undefined)[]>();

/** Best time over each record distance, across all runs with times. */
export function personalBests(runs: Run[], distances = RECORD_DISTANCES): PersonalBest[] {
  const out: PersonalBest[] = distances.map((distance) => ({ distance }));
  for (const r of runs) {
    if (!r.hasTime) continue;
    let efforts = effortCache.get(r);
    if (!efforts) {
      const profile = buildProfile(r.segments);
      efforts = distances.map((d) => (profile ? bestEffort(profile, d) : undefined));
      effortCache.set(r, efforts);
    }
    efforts.forEach((sec, i) => {
      if (sec !== undefined && (out[i].seconds === undefined || sec < out[i].seconds!)) out[i] = { distance: distances[i], seconds: sec, runId: r.id, date: runDate(r), type: r.type };
    });
  }
  return out;
}
