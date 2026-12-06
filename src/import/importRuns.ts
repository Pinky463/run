// Turning files into stored runs: parse → compute stats → skip duplicates → save.

import type { Run } from '../model/run';
import type { PlannedRun } from '../model/plan';
import { applyPlanType } from '../analysis/plans';
import { parseGpx } from '../parsers/gpx';
import { computeStats } from '../analysis/stats';
import { haversine } from '../analysis/distance';

/** The part of the storage the importer needs (so it can be swapped or faked in tests). */
export interface RunSink {
  allRuns(): Promise<Run[]>;
  addRun(run: Run): Promise<void>;
}

export interface ImportSummary {
  imported: Run[];
  duplicates: string[]; // file names
  failed: { file: string; reason: string }[];
  warnings: { file: string; messages: string[] }[];
}

/** A random id. (crypto.randomUUID only exists on https/localhost, so there's a fallback.) */
export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

/** Builds a Run from the text of a GPX file. Throws if the file can't be read. */
export function buildRun(text: string, fileName: string, now = Date.now(), id = newId()): { run: Run; warnings: string[] } {
  const track = parseGpx(text);
  const run: Run = {
    id,
    source: 'gpx',
    fileName,
    importedAt: now,
    startTime: track.startTime,
    name: track.name || undefined,
    segments: track.segments,
    hasTime: track.hasTime,
    stats: computeStats(track.segments, track.hasTime),
  };
  return { run, warnings: track.warnings };
}

/**
 * Finds an existing run that is the same run as `run`:
 * - with times: start within 1 minute and distance within 5%;
 * - without times: same first point (within 25 m) and distance within 1%.
 */
export function findDuplicate(run: Run, existing: Run[]): Run | undefined {
  const close = (a: number, b: number, fraction: number) => Math.abs(a - b) <= Math.max(a, b) * fraction + 1;
  const first = (r: Run) => r.segments[0][0];
  return existing.find((other) => {
    if (run.startTime !== undefined && other.startTime !== undefined) {
      return Math.abs(run.startTime - other.startTime) <= 60_000 && close(run.stats.distance, other.stats.distance, 0.05);
    }
    if (run.startTime === undefined && other.startTime === undefined) {
      return haversine(first(run), first(other)) <= 25 && close(run.stats.distance, other.stats.distance, 0.01);
    }
    return false;
  });
}

/**
 * Imports files one by one; one bad file never stops the others.
 * A run on a day with a planned run gets the plan's type.
 */
export async function importFiles(
  files: { name: string; text(): Promise<string> }[],
  sink: RunSink,
  plans: PlannedRun[] = [],
): Promise<ImportSummary> {
  const summary: ImportSummary = { imported: [], duplicates: [], failed: [], warnings: [] };
  const existing = await sink.allRuns();
  for (const file of files) {
    try {
      const built = buildRun(await file.text(), file.name);
      const run = applyPlanType(built.run, plans);
      const warnings = built.warnings;
      if (findDuplicate(run, existing)) {
        summary.duplicates.push(file.name);
        continue;
      }
      await sink.addRun(run);
      existing.push(run); // so duplicates within the same batch are caught too
      summary.imported.push(run);
      if (warnings.length) summary.warnings.push({ file: file.name, messages: warnings });
    } catch (err) {
      summary.failed.push({ file: file.name, reason: err instanceof Error ? err.message : String(err) });
    }
  }
  return summary;
}
