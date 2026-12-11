// Reads a FIT *workout* file: a planned session for a watch (not a recorded run).
// Zoned's "Export → Garmin" writes one (see github.com/alarboulletmarin/zoned,
// src/lib/export/fitEncoder.ts): a workout message with the name, then one
// workout_step per step, each with a name (cut at 32 bytes), a time, a heart-rate zone and an
// intensity (warmup / active / rest / cooldown). Repeats are written out step by step.
// Decoded with Garmin's FIT SDK, like recorded runs (fit.ts).

import { Decoder, Stream } from '@garmin/fitsdk';
import type { WorkoutStep } from '../model/plan';
import { looksLikeFit } from './fitHeader';

interface FitWorkoutStep {
  wktStepName?: string;
  durationType?: string;
  durationTime?: number; // seconds
  targetType?: string;
  targetHrZone?: number;
  intensity?: string;
}

const KINDS: WorkoutStep['kind'][] = ['warmup', 'active', 'rest', 'cooldown'];

/** The workout's name and steps. Throws an Error with a readable message if it isn't a workout. */
export function readFitWorkout(bytes: Uint8Array): { name?: string; steps: WorkoutStep[] } {
  if (!looksLikeFit(bytes)) throw new Error('This is not a Garmin (.fit) file.');
  const { messages } = new Decoder(Stream.fromByteArray(bytes)).read();
  // The SDK decodes enums to words ("time", "heartRate", "warmup"); we only look at those few fields.
  const raw = (messages.workoutStepMesgs ?? []) as unknown as FitWorkoutStep[];
  const steps: WorkoutStep[] = [];
  for (const s of raw) {
    // Only steps that last a time (that's all Zoned writes); "repeat" or distance steps are skipped.
    if (s.durationType !== 'time' || !(Number(s.durationTime) > 0)) continue;
    const zone = s.targetType === 'heartRate' && Number(s.targetHrZone) >= 1 && Number(s.targetHrZone) <= 5 ? Number(s.targetHrZone) : undefined;
    steps.push({
      // A name cut in the middle of a letter ends in an "unknown character" (\uFFFD): drop that.
      // Names that fill all 32 bytes were cut by Zoned: add "…" so it doesn't look like a typo.
      name: (s.wktStepName ?? '').replace(/\uFFFD+$/, '').trim() + (new TextEncoder().encode(s.wktStepName ?? '').length >= 31 ? '…' : ''),
      seconds: Math.round(Number(s.durationTime)),
      zone,
      kind: KINDS.includes(s.intensity as WorkoutStep['kind']) ? (s.intensity as WorkoutStep['kind']) : 'active',
    });
  }
  if (!steps.length) {
    throw new Error(messages.recordMesgs?.length
      ? 'This is a recorded run, not a workout. Import runs on the Done page.'
      : 'No workout steps found in this file. In Zoned, open the workout, tap Export and choose Garmin.');
  }
  const name = String(messages.workoutMesgs?.[0]?.wktName ?? '').replace(/\uFFFD+$/, '').trim();
  return { name: name || undefined, steps };
}
