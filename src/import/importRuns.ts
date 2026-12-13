// Turning files (GPX or FIT) into stored runs: parse → compute stats → skip duplicates → save.

import type { ParsedTrack, Run } from '../model/run';
import type { PlannedRun } from '../model/plan';
import { applyPlan } from '../analysis/plans';
import { parseGpx } from '../parsers/gpx';
import { looksLikeFit } from '../parsers/fitHeader';
import { computeStats, gpsStats } from '../analysis/stats';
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
  return runFromTrack(parseGpx(text), 'gpx', fileName, now, id);
}

/** Builds a Run from a parsed track (from any source). */
export function runFromTrack(track: ParsedTrack, source: Run['source'], fileName: string, now = Date.now(), id = newId()): { run: Run; warnings: string[] } {
  const run: Run = {
    id,
    source,
    fileName,
    importedAt: now,
    startTime: track.startTime,
    name: track.name || undefined,
    segments: track.segments,
    hasTime: track.hasTime,
    stats: computeStats(track.segments, track.hasTime),
    ...(track.laps ? { laps: track.laps } : {}),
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
  // Compare what the GPS measured: a run with an official distance is still the same file.
  const dist = (r: Run) => gpsStats(r).distance;
  return existing.find((other) => {
    if (other.segments.length === 0) return false; // a swim logged by hand: never a duplicate of a file
    if (run.startTime !== undefined && other.startTime !== undefined) {
      return Math.abs(run.startTime - other.startTime) <= 60_000 && close(dist(run), dist(other), 0.05);
    }
    if (run.startTime === undefined && other.startTime === undefined) {
      return haversine(first(run), first(other)) <= 25 && close(dist(run), dist(other), 0.01);
    }
    return false;
  });
}

/**
 * Imports files one by one; one bad file never stops the others.
 * A run on a day with a planned run gets the plan's type.
 */
/** A file to import: the browser's File, or a stand-in in tests. */
export interface ImportFile {
  name: string;
  text(): Promise<string>;
  arrayBuffer?(): Promise<ArrayBuffer>;
}

/**
 * Reads one file as a run. FIT files are recognised by their header (not by
 * the name); the FIT decoder is only loaded when a FIT file comes along.
 */
export async function readRunFile(file: ImportFile, now = Date.now()): Promise<{ run: Run; warnings: string[] }> {
  if (file.arrayBuffer) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (looksLikeFit(bytes)) {
      const { parseFit } = await import('../parsers/fit');
      return runFromTrack(parseFit(bytes), 'fit', file.name, now);
    }
    return buildRun(new TextDecoder().decode(bytes), file.name, now);
  }
  return buildRun(await file.text(), file.name, now);
}

export async function importFiles(
  files: ImportFile[],
  sink: RunSink,
  plans: PlannedRun[] = [],
): Promise<ImportSummary> {
  const summary: ImportSummary = { imported: [], duplicates: [], failed: [], warnings: [] };
  const existing = await sink.allRuns();
  for (const file of files) {
    try {
      const built = await readRunFile(file);
      const run = applyPlan(built.run, plans);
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
