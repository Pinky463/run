// Reads a training plan exported from Zoned (zoned.run → a plan → Export → JSON)
// and turns its sessions into planned activities for this app.
//
// The file is Zoned's own plan format (open source, github.com/alarboulletmarin/zoned,
// `TrainingPlan` in src/types/plan.ts). The parts we use:
//   { config: { startDate?, createdAt, raceDistance?, raceName? },
//     weeks: [{ weekNumber, intermediateRace?, sessions: [
//       { dayOfWeek (0 = Mon … 6 = Sun), workoutId, sessionType, discipline?,
//         estimatedDurationMin, targetDistanceKm?, targetDurationMin?, notesEn?, status? } ] }] }
// A session's day = the Monday of the start date's week + (weekNumber − 1) weeks + dayOfWeek.
// The file only has workout codes ("END-001"), no names or blocks. Since 2026-12-19 those come from
// Zoned's library built into the app (zonedCatalogue.ts), in English, fitted to the time the plan
// gives each session the way Zoned does it (fitToTime.ts), plus the plan's pace note.

import type { PlannedRun } from '../model/plan';
import type { RunType } from '../model/run';
import { dayKey } from '../analysis/weeks';
import { fitToTime } from '../analysis/fitToTime';
import { flatSteps, workoutItems, workoutSeconds, zonedCode } from '../analysis/workout';
import type { ZonedWorkout } from './zonedCatalogue';

/** Zoned's session types → our run types. Types not listed (strength, cycling, yoga, rest…) are skipped. */
const TYPE_FOR: Record<string, RunType> = {
  recovery: 'Easy',
  endurance: 'Easy',
  long_run: 'Long',
  tempo: 'Tempo',
  threshold: 'Tempo',
  race_specific: 'Tempo',
  vo2max: 'Intervals',
  speed: 'Intervals',
  hills: 'Intervals',
  fartlek: 'Intervals',
  swimming: 'Swim',
};

/** Race distances in km (Zoned's RACE_DISTANCE_META), with a readable name. */
const RACES: Record<string, { km: number; label: string }> = {
  '5K': { km: 5, label: '5K' },
  '10K': { km: 10, label: '10K' },
  semi: { km: 21.1, label: 'Half marathon' },
  marathon: { km: 42.2, label: 'Marathon' },
  trail_short: { km: 30, label: 'Short trail' },
  trail: { km: 60, label: 'Trail' },
  ultra: { km: 100, label: 'Ultra trail' },
};

export interface ZonedImport {
  /** New plans, ready to save. */
  plans: PlannedRun[];
  /** The plan's name in Zoned, if any. */
  name?: string;
  /** Sessions left out because their day is already over. */
  past: number;
  /** Sessions left out because that day already has a plan of the same kind (run or swim). */
  taken: number;
  /** Sessions left out because they aren't a run or swim (strength, bike, rest day…). */
  other: number;
}

export class ZonedError extends Error {}

/** A local midnight Date from "2026-12-14" or "2026-12-14T09:00:00Z" (date part only for plain dates). */
function localDate(s: string): Date | undefined {
  const plain = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  const d = plain ? new Date(+plain[1], +plain[2] - 1, +plain[3]) : new Date(s);
  if (isNaN(d.getTime())) return undefined;
  d.setHours(0, 0, 0, 0);
  return d;
}

/** The Monday of the week containing `d` (local time). */
function mondayOf(d: Date): Date {
  const m = new Date(d);
  m.setDate(m.getDate() - ((m.getDay() + 6) % 7));
  return m;
}

const isObject = (x: unknown): x is Record<string, any> => typeof x === 'object' && x !== null;

/** True when the parsed JSON looks like a Zoned plan. */
export function looksLikeZonedPlan(x: unknown): boolean {
  return isObject(x) && isObject(x.config) && Array.isArray(x.weeks);
}

/**
 * Turns the text of a Zoned plan file into new plans.
 * `existing` = plans already in the app (days with a plan of the same kind are skipped);
 * sessions before `now`'s day are skipped too.
 */
export function plansFromZoned(
  text: string,
  existing: PlannedRun[],
  now: number,
  newId: () => string,
  library: Map<string, ZonedWorkout> = new Map(),
): ZonedImport {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new ZonedError('This is not a Zoned plan file (it should be the .json file from a plan’s Export menu in Zoned).');
  }
  if (!looksLikeZonedPlan(data)) {
    throw new ZonedError('This file is not a Zoned plan. In Zoned, open the plan, tap Export and choose JSON.');
  }
  const plan = data as Record<string, any>;
  const start = localDate(String(plan.config.startDate || plan.config.createdAt || ''));
  if (!start) throw new ZonedError('This Zoned plan has no start date.');
  const monday = mondayOf(start);
  const today = dayKey(now);

  // Days that already have a plan, per kind, so we never put two runs on one day.
  const taken = new Set(existing.filter((p) => !p.skipped).map((p) => `${p.date}|${p.type === 'Swim'}`));
  const result: ZonedImport = { plans: [], name: plan.nameEn || plan.name || undefined, past: 0, taken: 0, other: 0 };

  for (const week of plan.weeks) {
    if (!isObject(week) || !Array.isArray(week.sessions)) continue;
    for (const s of week.sessions) {
      if (!isObject(s) || typeof s.dayOfWeek !== 'number' || typeof week.weekNumber !== 'number') continue;
      const day = new Date(monday);
      day.setDate(day.getDate() + (week.weekNumber - 1) * 7 + s.dayOfWeek);
      const date = dayKey(day);

      // What kind of session is it?
      let p: PlannedRun | undefined;
      if (s.workoutId === '__race_day__' || s.workoutId === '__intermediate_race__') {
        const race = s.workoutId === '__race_day__' ? plan.config : week.intermediateRace ?? {};
        const meta = RACES[race.raceDistance];
        p = { id: '', date, type: 'Event', distance: meta?.km ?? 0, name: race.raceName || meta?.label || 'Race' };
        if (!meta) p.minutes = 60; // unknown race distance: still show it on the day
      } else {
        const type = s.discipline === 'cycling' ? undefined : TYPE_FOR[s.sessionType];
        if (!type) {
          result.other++;
          continue;
        }
        const km = Number(s.targetDistanceKm) || 0;
        // Zoned plans its sessions by time (the km are only its guess), so they're planned by time here
        // too (2026-12-19): the same time the workout is fitted to below.
        const minutes = Math.round(Number(s.estimatedDurationMin) || Number(s.targetDurationMin) || 0);
        if (minutes > 0) p = { id: '', date, type, distance: 0, minutes };
        else if (type !== 'Swim' && km > 0) p = { id: '', date, type, distance: Math.round(km * 10) / 10 };
        else {
          result.other++;
          continue;
        }
        // The workout itself, from the library: name, blocks fitted to the plan's time, description, tips.
        const w = library.get(String(s.workoutId));
        const pace = typeof s.notesEn === 'string' && s.notesEn.trim() ? s.notesEn.trim() : undefined;
        if (w) {
          p.name = w.name;
          p.workout = {
            items: minutes ? fitToTime(w.items, minutes) : w.items,
            link: zonedCode(w.id).link,
            about: w.about || undefined,
            tips: w.tips.length ? w.tips : undefined,
            pace,
          };
        }
      }

      if (date < today) {
        result.past++;
        continue;
      }
      const key = `${date}|${p.type === 'Swim'}`;
      if (taken.has(key)) {
        result.taken++;
        continue;
      }
      taken.add(key);
      if (s.status === 'skipped') p.skipped = true;
      result.plans.push({ ...p, id: newId() });
    }
  }
  result.plans.sort((a, b) => a.date.localeCompare(b.date));
  return result;
}

/**
 * Plans imported from a Zoned plan before 2026-12-19 were planned by km. Zoned plans by time, so
 * such a plan (recognised by its pace note, which only the plan import sets) is switched to the
 * time of its workout. Returns the changed plan, or undefined when nothing needs to change.
 */
export function zonedPlanByTime(p: PlannedRun): PlannedRun | undefined {
  if (!p.workout?.pace || p.minutes || !(p.distance > 0)) return undefined;
  const minutes = Math.round(workoutSeconds(flatSteps(workoutItems(p.workout))) / 60);
  return minutes > 0 ? { ...p, distance: 0, minutes } : undefined;
}
