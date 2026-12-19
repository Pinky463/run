// A planned activity's info page (before editing), plans by time shown in hours, Zoned plans by time.
import { describe, expect, it } from 'vitest';
import { planViewHtml, planPreviewHtml, emptyDraft } from '../src/ui/planPage';
import { formatPlanTotal, planAmount } from '../src/ui/format';
import { workoutTotal } from '../src/analysis/workout';
import { zonedPlanByTime } from '../src/import/zonedPlan';
import type { PlannedRun, WorkoutRepeat } from '../src/model/plan';

const now = new Date(2026, 11, 19, 9).getTime();
const reps: WorkoutRepeat = { count: 6, steps: [{ name: 'Hard', seconds: 180, zone: 4, kind: 'active' }], between: [{ name: '', seconds: 120, kind: 'rest' }] };
const plan: PlannedRun = {
  id: 'p1', date: '2026-12-22', distance: 0, minutes: 45, name: 'Hill reps', type: 'Intervals',
  workout: { items: [{ name: '', seconds: 600, kind: 'warmup' }, reps], pace: 'Threshold pace: 6:21 - 6:38/km', about: 'Short hills.', tips: ['Stay tall'] },
};

describe('plan info page', () => {
  it('shows the plan to read, with an Edit button and no form', () => {
    const html = planViewHtml(plan, [], now);
    expect(html).toContain('<h1>Hill reps</h1>');
    expect(html).toContain('In 3 days');
    expect(html).toContain('Threshold pace');
    expect(html).toContain('Stay tall');
    expect(html).toContain('data-action="plan-edit" data-id="p1"');
    // nothing to change here: no form, no builder buttons
    expect(html).not.toContain('<form');
    expect(html).not.toContain('data-action="wk-');
    expect(html).not.toContain('data-wk-code');
    expect(html).toContain('<b>6×</b>');
  });

  it('says when a plan is done or skipped', () => {
    expect(planViewHtml({ ...plan, skipped: true }, [], now)).toContain('Skipped');
    expect(planViewHtml({ ...plan, name: undefined }, [], now)).toContain('<h1>Planned run</h1>');
  });
});

describe('whole hours', () => {
  it('shows times from an hour on in hours: 1h, 1h 30', () => {
    expect(planAmount({ distance: 0, minutes: 60 })).toEqual({ num: '1', unit: 'h' });
    expect(planAmount({ distance: 0, minutes: 120 })).toEqual({ num: '2', unit: 'h' });
    expect(planAmount({ distance: 0, minutes: 45 })).toEqual({ num: '45', unit: 'min' });
    expect(planAmount({ distance: 0, minutes: 90 })).toEqual({ num: '1h 30', unit: '' });
    expect(planAmount({ distance: 0, minutes: 65 })).toEqual({ num: '1h 05', unit: '' });
    expect(formatPlanTotal(13, 60)).toBe('13 km + 1h');
    expect(formatPlanTotal(0, 90)).toBe('1h 30');
    expect(workoutTotal([{ name: '', seconds: 3600, kind: 'active' }])).toBe('1h');
    expect(workoutTotal([{ name: '', seconds: 5400, kind: 'active' }])).toBe('1h 30');
    const preview = (m: string) => planPreviewHtml({ ...emptyDraft('2026-12-22'), by: 'time', minutes: m }, now);
    expect(preview('60')).toContain('<span class="stub-km">1</span><span class="stub-unit">h</span>');
    expect(preview('90')).toContain('<span class="stub-km is-long">1h 30</span></span>');
  });
});

describe('Zoned plans by time', () => {
  it('switches a plan imported by km to the time of its workout, once', () => {
    const old: PlannedRun = { id: 'z', date: '2026-12-22', distance: 4, type: 'Intervals', workout: { items: plan.workout!.items, pace: 'Easy pace' } };
    expect(zonedPlanByTime(old)).toMatchObject({ distance: 0, minutes: 10 + 6 * 3 + 5 * 2 });
    expect(zonedPlanByTime({ ...old, distance: 0, minutes: 38 })).toBeUndefined();
    // plans without a Zoned pace note are yours: left alone
    expect(zonedPlanByTime({ ...old, workout: { items: old.workout!.items } })).toBeUndefined();
  });
});
