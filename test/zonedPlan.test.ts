// A whole Zoned plan (.json) → planned activities, filled in from Zoned's library (made-up plan).
import { describe, expect, it } from 'vitest';
import { plansFromZoned, ZonedError } from '../src/import/zonedPlan';
import { zonedLibrary } from '../src/import/zonedCatalogue';
import { fitToTime } from '../src/analysis/fitToTime';
import { flatSteps, isRepeat, workoutSeconds } from '../src/analysis/workout';
import { workoutHtml } from '../src/ui/planPage';
import type { WorkoutItem, WorkoutRepeat, WorkoutStep } from '../src/model/plan';

const session = (dayOfWeek: number, workoutId: string, sessionType: string, extra: object = {}) => ({
  dayOfWeek, workoutId, sessionType, isKeySession: false, estimatedDurationMin: 30, targetDistanceKm: 4, targetDurationMin: 30, ...extra,
});

const plan = (weeks: object[]) =>
  JSON.stringify({ name: 'Construction de base', nameEn: 'Base Building', config: { startDate: '2026-12-21', createdAt: '2026-12-19' }, weeks });

let n = 0;
const id = () => `p${n++}`;
const now = new Date(2026, 11, 19).getTime();

describe('Zoned plan import', () => {
  it('puts each run on its day, in English, with the workout from the library and the pace note', async () => {
    const text = plan([
      { weekNumber: 1, sessions: [
        session(0, 'END-013', 'endurance', { estimatedDurationMin: 24, notesEn: 'Easy pace: 7:31 - 8:47/km' }),
        session(5, 'LR-013', 'long_run', { estimatedDurationMin: 48, targetDistanceKm: 5.5, notesEn: 'Easy pace: 7:31 - 8:47/km\nLong run: 5.5 km (~45 min)' }),
        session(3, 'STR-001', 'strength'),
      ] },
    ]);
    const z = plansFromZoned(text, [], now, id, await zonedLibrary());
    expect(z.name).toBe('Base Building');
    expect(z.other).toBe(1); // strength left out
    // by time, like Zoned plans them (the km are only Zoned's guess)
    expect(z.plans.map((p) => [p.date, p.type, p.distance, p.minutes])).toEqual([
      ['2026-12-21', 'Easy', 0, 24],
      ['2026-12-26', 'Long', 0, 48],
    ]);
    const long = z.plans[1];
    expect(long.name).toBe('Beginner Long Run');
    expect(long.workout!.link).toBe('https://zoned.run/workout/LR-013');
    expect(long.workout!.pace).toContain('Long run: 5.5 km');
    expect(long.workout!.about).toBeTruthy();
    // fitted to the plan's 48 minutes (the library's own version is longer)
    expect(Math.round(workoutSeconds(flatSteps(long.workout!.items)) / 60)).toBe(48);
  });

  it('still adds a session whose code is not in the library, without a workout', async () => {
    const z = plansFromZoned(plan([{ weekNumber: 1, sessions: [session(1, 'END-999', 'endurance')] }]), [], now, id, await zonedLibrary());
    expect(z.plans[0]).toMatchObject({ type: 'Easy', distance: 0, minutes: 30 });
    expect(z.plans[0].workout).toBeUndefined();
  });

  it('leaves out past days and days that already have a run planned', async () => {
    const text = plan([{ weekNumber: 1, sessions: [session(0, 'END-013', 'endurance'), session(2, 'END-013', 'endurance')] }]);
    const z = plansFromZoned(text, [{ id: 'x', date: '2026-12-23', distance: 5 }], new Date(2026, 11, 22).getTime(), id, await zonedLibrary());
    expect(z.past).toBe(1);
    expect(z.taken).toBe(1);
    expect(z.plans).toHaveLength(0);
  });

  it('explains a file that is not a Zoned plan', () => {
    expect(() => plansFromZoned('not json', [], now, id)).toThrow(ZonedError);
    expect(() => plansFromZoned('{"a":1}', [], now, id)).toThrow(/not a Zoned plan/);
  });

  it('shows the pace note above the description in the plan form', () => {
    const html = workoutHtml({ items: [], about: 'Easy run.', pace: 'Easy pace: 7:31 - 8:47/km\nLong run: 5.5 km' });
    expect(html).toContain('<p class="wk-pace">Easy pace: 7:31 - 8:47/km<br>Long run: 5.5 km</p>');
  });
});

// ---- Zoned's rule for fitting a workout to the plan's time ----
const step = (seconds: number, kind: WorkoutStep['kind'], name = ''): WorkoutStep => ({ name, seconds, kind });
const minutesOf = (items: WorkoutItem[]) => workoutSeconds(flatSteps(items)) / 60;

describe('fitToTime', () => {
  const longRun = [step(600, 'warmup'), step(4200, 'active', '50-65min easy running'), step(600, 'cooldown')]; // 90 min

  it('shrinks the steady main block first, keeps warm-up and cool-down, in whole minutes', () => {
    const fitted = fitToTime(longRun, 60);
    expect(minutesOf(fitted)).toBe(60);
    expect((fitted[0] as WorkoutStep).seconds).toBe(600);
    expect((fitted[1] as WorkoutStep).seconds).toBe(40 * 60);
    expect((fitted[2] as WorkoutStep).seconds).toBe(600);
    // a name starting with the old time loses it
    expect((fitted[1] as WorkoutStep).name).toBe('Easy running');
  });

  it('shrinks warm-up and cool-down too once the main block is down to half', () => {
    const fitted = fitToTime(longRun, 48);
    expect(minutesOf(fitted)).toBe(48);
    expect((fitted[1] as WorkoutStep).seconds).toBeGreaterThanOrEqual(34 * 60); // about half of 70 min
    expect((fitted[0] as WorkoutStep).seconds).toBeLessThan(600);
  });

  it('leaves a workout alone when it already fits (within a minute)', () => {
    expect(fitToTime(longRun, 90)).toBe(longRun);
    expect(fitToTime(longRun, 0)).toBe(longRun);
  });

  it('never makes a rep shorter: changes the number of reps when warm-up/cool-down cannot make up the time', () => {
    const reps: WorkoutRepeat = { count: 10, steps: [step(60, 'active')], between: [step(60, 'rest')] }; // 19 min
    const intervals = [step(600, 'warmup'), reps, step(600, 'cooldown')]; // 39 min
    const fitted = fitToTime(intervals, 25);
    const r = fitted.find(isRepeat)!;
    expect((r.steps[0] as WorkoutStep).seconds).toBe(60);
    expect(r.count).toBeLessThan(10);
    expect(Math.abs(minutesOf(fitted) - 25)).toBeLessThanOrEqual(1);
  });

  it('changes the inner count of "2 sets of 12 reps"', () => {
    const sets: WorkoutRepeat = { count: 2, steps: [{ count: 12, steps: [step(30, 'active')], between: [step(30, 'rest')] }], between: [step(180, 'rest')] };
    const fitted = fitToTime([sets], 60);
    const outer = fitted[0] as WorkoutRepeat;
    expect(outer.count).toBe(2);
    expect((outer.steps[0] as WorkoutRepeat).count).toBeGreaterThan(12);
  });
});
