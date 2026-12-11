import { describe, expect, it } from 'vitest';
import { plansFromZoned, ZonedError } from '../src/import/zonedPlan';
import { planPageHtml } from '../src/ui/planPage';
import type { PlannedRun } from '../src/model/plan';

// A made-up Zoned plan in Zoned's JSON shape: starts Wednesday 9 December 2026,
// so week 1 begins on Monday 7 December.
const zoned = {
  id: 'x',
  name: 'Marathon plan',
  config: { createdAt: '2026-12-01T10:00:00.000Z', startDate: '2026-12-09', raceDistance: 'marathon', raceName: 'City Marathon' },
  weeks: [
    {
      weekNumber: 1,
      sessions: [
        { dayOfWeek: 0, workoutId: 'END-001', sessionType: 'endurance', isKeySession: false, estimatedDurationMin: 40, targetDistanceKm: 7 }, // Mon 7 Dec (past)
        { dayOfWeek: 3, workoutId: 'VMA-002', sessionType: 'vo2max', isKeySession: true, estimatedDurationMin: 55, targetDistanceKm: 9.46 }, // Thu 10 Dec
        { dayOfWeek: 4, workoutId: 'STR-008', sessionType: 'strength', isKeySession: false, estimatedDurationMin: 30 }, // Fri: not a run
        { dayOfWeek: 5, workoutId: 'SWM-001', sessionType: 'swimming', discipline: 'swimming', isKeySession: false, estimatedDurationMin: 60 }, // Sat 12 Dec
        { dayOfWeek: 6, workoutId: 'LR-001', sessionType: 'long_run', isKeySession: true, estimatedDurationMin: 100 }, // Sun 13 Dec, no km
      ],
    },
    {
      weekNumber: 2,
      intermediateRace: { raceDistance: '10K' },
      sessions: [
        { dayOfWeek: 1, workoutId: 'TMP-003', sessionType: 'threshold', isKeySession: false, estimatedDurationMin: 50, targetDistanceKm: 10 }, // Tue 15 Dec
        { dayOfWeek: 2, workoutId: 'CYC-001', sessionType: 'endurance', discipline: 'cycling', isKeySession: false, estimatedDurationMin: 60 }, // bike: left out
        { dayOfWeek: 5, workoutId: '__intermediate_race__', sessionType: 'race_specific', isKeySession: true, estimatedDurationMin: 0 }, // Sat 19 Dec
        { dayOfWeek: 6, workoutId: '__race_day__', sessionType: 'race_specific', isKeySession: true, estimatedDurationMin: 0 }, // Sun 20 Dec
      ],
    },
  ],
};

const now = new Date(2026, 11, 9, 8).getTime(); // Wednesday 9 December 2026
let n = 0;
const id = () => `z${++n}`;

describe('Zoned plan import', () => {
  it('puts each session on the right day with our type, distance or time', () => {
    const z = plansFromZoned(JSON.stringify(zoned), [], now, id);
    const short = z.plans.map(({ date, type, distance, minutes, name }) => ({ date, type, distance, minutes, name }));
    expect(short).toEqual([
      { date: '2026-12-10', type: 'Intervals', distance: 9.5, minutes: undefined, name: undefined },
      { date: '2026-12-12', type: 'Swim', distance: 0, minutes: 60, name: undefined },
      { date: '2026-12-13', type: 'Long', distance: 0, minutes: 100, name: undefined },
      { date: '2026-12-15', type: 'Tempo', distance: 10, minutes: undefined, name: undefined },
      { date: '2026-12-19', type: 'Event', distance: 10, minutes: undefined, name: '10K' },
      { date: '2026-12-20', type: 'Event', distance: 42.2, minutes: undefined, name: 'City Marathon' },
    ]);
    expect(z).toMatchObject({ name: 'Marathon plan', past: 1, other: 2, taken: 0 });
    expect(new Set(z.plans.map((p) => p.id)).size).toBe(6);
  });

  it('skips days that already have a plan of the same kind', () => {
    const existing: PlannedRun[] = [
      { id: 'a', date: '2026-12-10', distance: 5 }, // a run: Zoned's Thursday run is left out
      { id: 'b', date: '2026-12-15', distance: 0, minutes: 45, type: 'Swim' }, // a swim: the Tuesday run still fits
    ];
    const z = plansFromZoned(JSON.stringify(zoned), existing, now, id);
    expect(z.taken).toBe(1);
    expect(z.plans.map((p) => p.date)).not.toContain('2026-12-10');
    expect(z.plans.map((p) => p.date)).toContain('2026-12-15');
  });

  it('uses the creation date when there is no start date', () => {
    const plan = { ...zoned, config: { createdAt: '2026-12-16T09:00:00Z' } };
    const z = plansFromZoned(JSON.stringify(plan), [], now, id);
    expect(z.plans[0].date).toBe('2026-12-14'); // week 1 = the week of Wed 16 Dec, so its Monday session is on the 14th
  });

  it('explains files that are not a Zoned plan', () => {
    expect(() => plansFromZoned('not json', [], now, id)).toThrow(ZonedError);
    expect(() => plansFromZoned('{"app":"runlog","runs":[]}', [], now, id)).toThrow(/not a Zoned plan/);
  });

  it('has an Import button on the Plan page', () => {
    const html = planPageHtml([], [], { year: 2026, month: 11, open: true }, now);
    expect(html).toContain('data-action="import-zoned"');
    expect(html).toContain('data-action="new-plan"');
  });
});
