// Reads a FIT file (the binary format of Garmin and most sports apps, e.g. Runna)
// into the same ParsedTrack shape as the GPX parser.
//
// The decoding itself is done by Garmin's official FIT SDK. This file only
// picks out what we need:
// - "record" messages: one per second or so, with position, time, elevation, heart rate;
// - "event" messages: the timer being stopped and started (pauses);
// - "workout" / "session" messages: a name and the sport, if present.

import { Decoder, Stream } from '@garmin/fitsdk';
import type { Lap, ParsedTrack, TrackPoint } from '../model/run';
import { looksLikeFit } from './fitHeader';

/** FIT stores positions as "semicircles": 2^31 of them make 180 degrees. */
const SEMICIRCLE = 180 / 2 ** 31;


interface FitRecord {
  timestamp?: Date;
  positionLat?: number;
  positionLong?: number;
  altitude?: number;
  enhancedAltitude?: number;
  heartRate?: number;
}

interface FitEvent {
  timestamp?: Date;
  event?: string;
  eventType?: string;
}

export function parseFit(bytes: Uint8Array): ParsedTrack {
  if (!looksLikeFit(bytes)) throw new Error('This does not look like a FIT file.');
  const decoder = new Decoder(Stream.fromByteArray(bytes));
  const { messages, errors } = decoder.read({ mergeHeartRates: true });
  const warnings: string[] = [];
  // A damaged end of file is common (e.g. a recording that crashed); keep what was read.
  if (errors.length) warnings.push(`Part of the file could not be read (${errors.length} problem${errors.length > 1 ? 's' : ''}); the rest was imported.`);

  const records = ((messages.recordMesgs ?? []) as FitRecord[]).filter((r) => r.timestamp instanceof Date);
  records.sort((a, b) => a.timestamp!.getTime() - b.timestamp!.getTime());
  const withPosition = records.filter((r) => r.positionLat !== undefined && r.positionLong !== undefined);
  if (withPosition.length === 0) {
    throw new Error(records.length
      ? 'This FIT file has no GPS points (a treadmill or indoor run?), so there is no route to show.'
      : messages.workoutStepMesgs?.length
        ? 'This is a planned workout, not a recorded run. Import it on the Plan page.'
        : 'This FIT file has no recorded points.');
  }

  // Pauses: the timer stops, later starts again. Points recorded while stopped are left out.
  const timer = ((messages.eventMesgs ?? []) as FitEvent[])
    .filter((e) => e.event === 'timer' && e.timestamp instanceof Date)
    .sort((a, b) => a.timestamp!.getTime() - b.timestamp!.getTime());

  const segments: TrackPoint[][] = [];
  let current: TrackPoint[] = [];
  let paused = false;
  let e = 0;
  let skipped = 0;
  for (const r of records) {
    const t = r.timestamp!.getTime();
    while (e < timer.length && timer[e].timestamp!.getTime() <= t) {
      const type = timer[e].eventType ?? '';
      if (type.startsWith('stop')) paused = true;
      else if (type === 'start' && paused) {
        paused = false;
        if (current.length) segments.push(current);
        current = [];
      }
      e++;
    }
    if (paused) continue;
    if (r.positionLat === undefined || r.positionLong === undefined) continue; // e.g. GPS not yet found
    const lat = r.positionLat * SEMICIRCLE;
    const lon = r.positionLong * SEMICIRCLE;
    if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180) || (lat === 0 && lon === 0)) {
      skipped++;
      continue;
    }
    const p: TrackPoint = { lat, lon, t };
    const ele = r.enhancedAltitude ?? r.altitude;
    if (ele !== undefined && Number.isFinite(ele)) p.ele = ele;
    if (r.heartRate !== undefined && r.heartRate > 0) p.hr = r.heartRate;
    current.push(p);
  }
  if (current.length) segments.push(current);
  if (skipped) warnings.push(`Skipped ${skipped} point${skipped > 1 ? 's' : ''} with an impossible position.`);

  const laps = readLaps(messages);

  const workout = (messages.workoutMesgs ?? [])[0] as { wktName?: string } | undefined;
  const session = (messages.sessionMesgs ?? [])[0] as { sport?: string } | undefined;
  const all = segments.flat();
  return {
    name: workout?.wktName?.trim() || undefined,
    type: session?.sport,
    segments,
    hasTime: true,
    startTime: all[0]?.t,
    warnings,
    ...(laps.length > 1 ? { laps } : {}),
  };
}

interface FitLap {
  startTime?: Date;
  totalDistance?: number;
  totalTimerTime?: number;
  intensity?: string;
  wktStepIndex?: number;
  avgHeartRate?: number;
  maxHeartRate?: number;
}

interface FitStep {
  messageIndex?: number;
  wktStepName?: string;
}

/**
 * The laps, in order. A lap that belongs to a workout step gets that step's
 * name (if it has one).
 */
function readLaps(messages: { lapMesgs?: unknown[]; workoutStepMesgs?: unknown[] }): Lap[] {
  const steps = (messages.workoutStepMesgs ?? []) as FitStep[];
  const stepName = (i?: number) => {
    if (i === undefined) return undefined;
    const step = steps.find((s) => s.messageIndex === i) ?? steps[i];
    return step?.wktStepName?.trim() || undefined;
  };
  return ((messages.lapMesgs ?? []) as FitLap[])
    .filter((l) => l.startTime instanceof Date)
    .sort((a, b) => a.startTime!.getTime() - b.startTime!.getTime())
    .map((l) => {
      const lap: Lap = { start: l.startTime!.getTime() };
      if (l.totalDistance !== undefined) lap.distance = l.totalDistance;
      if (l.totalTimerTime !== undefined) lap.duration = l.totalTimerTime;
      if (l.intensity) lap.intensity = l.intensity;
      const name = stepName(l.wktStepIndex);
      if (name) lap.name = name;
      if (l.avgHeartRate) lap.avgHr = l.avgHeartRate;
      if (l.maxHeartRate) lap.maxHr = l.maxHeartRate;
      return lap;
    });
}
