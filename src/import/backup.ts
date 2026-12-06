// Backups: all runs, plans and settings in one JSON file.
// Browser storage can be cleared (e.g. when the phone is low on space), so
// this file is the only copy outside the browser. Keep it somewhere safe.

import type { Run } from '../model/run';
import type { PlannedRun } from '../model/plan';

export interface Backup {
  app: 'runlog';
  version: 1;
  exportedAt: string;
  runs: Run[];
  plans: PlannedRun[];
  settings: { privacyZone?: number };
}

export function makeBackup(runs: Run[], plans: PlannedRun[], settings: Backup['settings'], now = new Date()): Backup {
  return { app: 'runlog', version: 1, exportedAt: now.toISOString(), runs, plans, settings };
}

/** "runlog-backup-2026-12-06.json" */
export const backupFileName = (now = new Date()) =>
  `runlog-backup-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}.json`;

export class BackupError extends Error {}

/** Reads a backup file. Throws BackupError if it isn't one. Skips runs or plans that look broken. */
export function parseBackup(text: string): { backup: Backup; skipped: number } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new BackupError('This file is not a Runlog backup (it is not valid JSON).');
  }
  const b = data as Partial<Backup>;
  if (!b || b.app !== 'runlog' || !Array.isArray(b.runs) || !Array.isArray(b.plans)) {
    throw new BackupError('This file is not a Runlog backup.');
  }
  const runs = b.runs.filter(isRun);
  const plans = b.plans.filter(isPlan);
  const skipped = b.runs.length - runs.length + (b.plans.length - plans.length);
  const zone = b.settings?.privacyZone;
  return {
    backup: {
      app: 'runlog',
      version: 1,
      exportedAt: String(b.exportedAt ?? ''),
      runs,
      plans,
      settings: typeof zone === 'number' && zone >= 0 && zone <= 2000 ? { privacyZone: zone } : {},
    },
    skipped,
  };
}

/** What a backup would add: runs and plans whose id isn't in the app yet. */
export function newItems(backup: Backup, runs: Run[], plans: PlannedRun[]) {
  const runIds = new Set(runs.map((r) => r.id));
  const planIds = new Set(plans.map((p) => p.id));
  return {
    runs: backup.runs.filter((r) => !runIds.has(r.id)),
    plans: backup.plans.filter((p) => !planIds.has(p.id)),
  };
}

function isRun(r: unknown): r is Run {
  const x = r as Run;
  return (
    !!x && typeof x.id === 'string' && Array.isArray(x.segments) && x.segments.every(Array.isArray) &&
    typeof x.stats?.distance === 'number' && typeof x.importedAt === 'number'
  );
}

function isPlan(p: unknown): p is PlannedRun {
  const x = p as PlannedRun;
  return !!x && typeof x.id === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x.date) && typeof x.distance === 'number';
}
