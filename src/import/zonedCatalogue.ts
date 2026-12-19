// Zoned's workout library, built into the app (src/data/zonedWorkouts.json, made by
// scripts/zoned-catalogue.py). Workouts by Zoned (https://zoned.run), CC BY 4.0.
// Type a code like VMA-001 and you get the whole workout in English, without the app asking
// Zoned (or anyone) for anything: the list is part of the app and works offline.

import type { WorkoutItem } from '../model/plan';

export interface ZonedWorkout {
  id: string; // "VMA-001"
  name: string; // "Classic 30/30"
  about: string; // one or two sentences on what it's for
  tips: string[];
  minutes?: number; // Zoned's estimate of the whole session
  items: WorkoutItem[];
}

let catalogue: Promise<Map<string, ZonedWorkout>> | undefined;

/** The whole library, by code ("VMA-001"). Loads the list (~40 kB) the first time. */
export function zonedLibrary(): Promise<Map<string, ZonedWorkout>> {
  catalogue ??= import('../data/zonedWorkouts.json').then(
    (m) => new Map((m.default.workouts as ZonedWorkout[]).map((w) => [w.id, w])),
  );
  return catalogue;
}

/** The workout with this code (any capitals), or undefined. */
export async function findZonedWorkout(code: string | undefined): Promise<ZonedWorkout | undefined> {
  if (!code) return undefined;
  return (await zonedLibrary()).get(code.toUpperCase());
}
