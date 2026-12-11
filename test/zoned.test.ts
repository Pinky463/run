import { describe, expect, it } from 'vitest';
import { readFitWorkout } from '../src/parsers/fitWorkout';
import { groupSteps, stepTime, workoutSeconds, zonedCode } from '../src/analysis/workout';
import { draftFor, emptyDraft, planFormHtml, planPageHtml } from '../src/ui/planPage';
import type { WorkoutStep } from '../src/model/plan';
import { classic3030, encodeZonedFit } from './helpers/zonedFit';

const step = (name: string, seconds: number, kind: WorkoutStep['kind'] = 'active', zone?: number): WorkoutStep => ({ name, seconds, kind, zone });

describe('Zoned workout (Garmin .fit) import', () => {
  it('reads the name and every step with its time, zone and kind', () => {
    const { name, steps } = readFitWorkout(classic3030());
    expect(name).toBe('Classic 30/30');
    expect(steps).toHaveLength(50);
    expect(steps[0]).toEqual({ name: 'Progressive jog', seconds: 900, zone: 2, kind: 'warmup' });
    expect(steps[2]).toEqual({ name: '30s VO2max', seconds: 30, zone: 5, kind: 'active' });
    expect(steps[3]).toEqual({ name: '30s jog Z1', seconds: 30, zone: 1, kind: 'rest' });
    expect(steps[1].name).toBe('Drills and 4x progressive accele…'); // cut by Zoned at 32 bytes
    expect(steps[49]).toEqual({ name: 'Recovery jog', seconds: 600, zone: 1, kind: 'cooldown' });
    expect(workoutSeconds(steps)).toBe(3360); // 56 min
  });

  it('groups the written-out repeats back: 2 sets of 12× 30 s, with recoveries between', () => {
    const items = groupSteps(readFitWorkout(classic3030()).steps);
    expect(items).toHaveLength(4); // warm-up, drills, the sets, cool-down
    expect(items[2]).toEqual({
      count: 2,
      steps: [{ count: 12, steps: [step('30s VO2max', 30, 'active', 5)], between: [step('30s jog Z1', 30, 'rest', 1)] }],
      between: [step('3min jog Z1', 180, 'rest', 1)],
    });
  });

  it('groups simple repeats without anything between', () => {
    const s = [step('jog', 600), step('stride', 20), step('stride', 20), step('stride', 20), step('jog', 300)];
    expect(groupSteps(s)).toEqual([step('jog', 600), { count: 3, steps: [step('stride', 20)], between: [] }, step('jog', 300)]);
  });

  it('explains files that are not a workout', () => {
    expect(() => readFitWorkout(new TextEncoder().encode('BEGIN:VCALENDAR'))).toThrow(/not a Garmin/);
    expect(() => readFitWorkout(encodeZonedFit('Empty', []))).toThrow(/No workout steps/);
  });

  it('gets the type and Zoned page from the file name', () => {
    expect(zonedCode('VMA-001.fit')).toEqual({ code: 'VMA-001', type: 'Intervals', link: 'https://zoned.run/workout/VMA-001', bike: false });
    expect(zonedCode('LR-012 2.fit')).toMatchObject({ type: 'Long', link: 'https://zoned.run/workout/LR-012' });
    expect(zonedCode('MIX-003.fit')).toMatchObject({ type: undefined, link: 'https://zoned.run/workout/MIX-003' });
    expect(zonedCode('CYC-001.fit').bike).toBe(true);
    expect(zonedCode('workout.fit')).toEqual({ bike: false });
  });

  it('writes step times simply', () => {
    expect([stepTime(30), stepTime(900), stepTime(90)]).toEqual(['30 s', '15 min', '1:30']);
  });

  it('shows the workout as an editable lane at the top of the plan form, with the link', () => {
    const steps = readFitWorkout(classic3030()).steps;
    const workout = { items: groupSteps(steps), link: 'https://zoned.run/workout/VMA-001' };
    const draft = { ...emptyDraft(), by: 'time' as const, minutes: '56', name: 'Classic 30/30', type: 'Intervals' as const, workout };
    const html = planFormHtml(draft, '', new Date(2026, 11, 11).getTime(), []);
    expect(html).toContain('<b>12×</b>');
    expect(html).toContain('<b>2×</b>');
    expect(html).toContain('<b>30 s</b> 30s VO2max');
    expect(html).toContain('href="https://zoned.run/workout/VMA-001" target="_blank" rel="noopener noreferrer">Read more on Zoned ›</a>');
    expect(html.indexOf('class="form-section workout"')).toBeLessThan(html.indexOf('plan-type-label'));
    expect(planPageHtml([], [], { year: 2026, month: 11, open: true }, 0)).toContain('data-action="import-zoned"');
  });

  it('opens plans imported before the builder (flat steps) as grouped blocks', () => {
    const steps = readFitWorkout(classic3030()).steps;
    const old = { id: 'p', date: '2026-12-14', distance: 0, minutes: 56, workout: { steps, link: 'x' } as any };
    expect(draftFor(old).workout).toEqual({ items: groupSteps(steps), link: 'x' });
  });
});
