// Storage in the browser's own database (IndexedDB), via the tiny `idb` library.
// Everything stays on this device. The rest of the app only uses the stores
// below, so a different storage (e.g. cloud sync) could replace this file later.

import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Run } from '../model/run';
import type { PlannedRun } from '../model/plan';

interface RunlogDB extends DBSchema {
  runs: { key: string; value: Run };
  plans: { key: string; value: PlannedRun };
  settings: { key: string; value: unknown };
}

let dbPromise: Promise<IDBPDatabase<RunlogDB>> | undefined;

function db() {
  // The version number goes up whenever the database layout changes;
  // `upgrade` then adds what's missing, keeping existing data.
  dbPromise ??= openDB<RunlogDB>('runlog', 2, {
    upgrade(database, oldVersion) {
      if (oldVersion < 1) {
        database.createObjectStore('runs', { keyPath: 'id' });
        database.createObjectStore('settings');
      }
      if (oldVersion < 2) {
        database.createObjectStore('plans', { keyPath: 'id' });
      }
    },
  });
  return dbPromise;
}

/** When a run happened: its start time, or the import time for files without times. */
export const runDate = (run: Run) => run.startTime ?? run.importedAt;

export const runStore = {
  /** All runs, newest first. */
  async allRuns(): Promise<Run[]> {
    const runs = await (await db()).getAll('runs');
    return runs.sort((a, b) => runDate(b) - runDate(a));
  },
  async getRun(id: string): Promise<Run | undefined> {
    return (await db()).get('runs', id);
  },
  async addRun(run: Run): Promise<void> {
    await (await db()).put('runs', run);
  },
  async deleteRun(id: string): Promise<void> {
    await (await db()).delete('runs', id);
  },
};

export const planStore = {
  /** All planned runs, earliest first. */
  async allPlans(): Promise<PlannedRun[]> {
    const plans = await (await db()).getAll('plans');
    return plans.sort((a, b) => a.date.localeCompare(b.date));
  },
  async putPlan(plan: PlannedRun): Promise<void> {
    await (await db()).put('plans', plan);
  },
  async deletePlan(id: string): Promise<void> {
    await (await db()).delete('plans', id);
  },
};

/** Small settings such as the privacy-zone distance. */
export const settingsStore = {
  async get<T>(key: string, fallback: T): Promise<T> {
    const value = await (await db()).get('settings', key);
    return value === undefined ? fallback : (value as T);
  },
  async set(key: string, value: unknown): Promise<void> {
    await (await db()).put('settings', value, key);
  },
};
