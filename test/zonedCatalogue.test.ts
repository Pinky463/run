// Zoned's workout library built into the app (src/data/zonedWorkouts.json, scripts/zoned-catalogue.py).
import { describe, expect, it } from 'vitest';
import { findZonedWorkout } from '../src/import/zonedCatalogue';
import { isRepeat, flatSteps } from '../src/analysis/workout';
import { emptyDraft, planFormHtml, workoutHtml } from '../src/ui/planPage';
import type { WorkoutItem, WorkoutRepeat } from '../src/model/plan';
import data from '../src/data/zonedWorkouts.json';

describe('Zoned library', () => {
  it('finds a workout by its code, any capitals, in English with its repeats', async () => {
    const w = (await findZonedWorkout('vma-001'))!;
    expect(w.name).toBe('Classic 30/30');
    expect(w.about).toMatch(/VO2max/);
    expect(w.tips.length).toBeGreaterThan(0);
    // 2 sets of (12 × 30 s fast / 30 s jog), 3 min between the sets
    const sets = w.items.find(isRepeat) as WorkoutRepeat;
    expect(sets.count).toBe(2);
    const reps = sets.steps[0] as WorkoutRepeat;
    expect(reps.count).toBe(12);
    expect(reps.steps[0]).toMatchObject({ name: 'VO2max', seconds: 30, zone: 5, kind: 'active' });
    expect(reps.between[0]).toMatchObject({ seconds: 30, zone: 1, kind: 'rest' });
    expect(sets.between[0]).toMatchObject({ seconds: 180, kind: 'rest' });
  });

  it('knows nothing about unknown codes or bike workouts', async () => {
    expect(await findZonedWorkout('XYZ-999')).toBeUndefined();
    expect(await findZonedWorkout('CYC-001')).toBeUndefined();
    expect(await findZonedWorkout(undefined)).toBeUndefined();
  });

  it('only holds blocks the app can show: a time or a distance, a known kind, zone 1–5', () => {
    const check = (items: WorkoutItem[]) => {
      for (const it of items) {
        if (isRepeat(it)) {
          expect(it.count).toBeGreaterThanOrEqual(2);
          expect(it.steps.length).toBeGreaterThan(0);
          check(it.steps);
          check(it.between);
        } else {
          expect(it.seconds > 0 || (it.metres ?? 0) > 0).toBe(true);
          expect(['warmup', 'active', 'rest', 'cooldown']).toContain(it.kind);
          if (it.zone !== undefined) expect(it.zone).toBeGreaterThanOrEqual(1);
          if (it.zone !== undefined) expect(it.zone).toBeLessThanOrEqual(5);
          expect(it.name).toBeTruthy();
        }
      }
    };
    expect(data.workouts.length).toBeGreaterThan(200);
    for (const w of data.workouts) {
      check(w.items as WorkoutItem[]);
      expect(flatSteps(w.items as WorkoutItem[]).length).toBeGreaterThan(0);
    }
  });

  it('shows what the workout is for, its tips and the credit to Zoned', async () => {
    const w = (await findZonedWorkout('VMA-001'))!;
    const html = workoutHtml({ items: w.items, link: 'https://zoned.run/workout/VMA-001', about: w.about, tips: w.tips });
    expect(html).toContain('wk-about');
    expect(html).toContain('Don&#39;t walk during recovery');
    expect(html).toContain('Workout by Zoned (zoned.run), CC BY 4.0');
    expect(html).toContain('value="VMA-001"');
    // a workout you made yourself has no such text
    expect(workoutHtml({ items: w.items })).not.toContain('wk-about');
  });

  it('offers the code field before there is a workout', () => {
    expect(planFormHtml(emptyDraft('2026-12-20'))).toContain('data-wk-code');
  });
});
