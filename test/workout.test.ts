import { describe, expect, it } from 'vitest';
import {
  addStep, codeFromLink, flatSteps, groupTop, zonedCode, moveAt, nextMetres, nextSeconds, removeAt, setCount, starterWorkout, ungroup, updateStep, workoutTotal,
} from '../src/analysis/workout';
import type { WorkoutItem, WorkoutStep } from '../src/model/plan';
import { emptyDraft, planFormHtml, planPageHtml } from '../src/ui/planPage';
import { workoutBarsHtml } from '../src/ui/workoutBars';
import { todayPageHtml } from '../src/ui/todayPage';

const s = (seconds: number, kind: WorkoutStep['kind'] = 'active', extra: Partial<WorkoutStep> = {}): WorkoutStep => ({ name: '', seconds, kind, ...extra });
// warm-up, 3 min hard, 2 min easy, cool-down (the builder's starting workout)
const start = starterWorkout();

describe('workout builder edits', () => {
  it('makes a repeat box from the ticked blocks (first to last)', () => {
    const items = groupTop(start, [2, 1], 6);
    expect(items).toHaveLength(3);
    expect(items[1]).toEqual({ count: 6, steps: [start[1], start[2]], between: [] });
    expect(workoutTotal(items)).toBe('50 min'); // 10 + 6 × 5 + 10
    expect(start).toHaveLength(4); // the old list is left alone
  });

  it('changes, moves, adds and removes blocks, also inside a box', () => {
    let items: WorkoutItem[] = groupTop(start, [1, 2], 6);
    items = updateStep(items, '1.s0', { metres: 400, zone: 5 });
    expect(items[1]).toMatchObject({ steps: [{ metres: 400, zone: 5 }, {}] });
    expect(workoutTotal(items)).toBe('32 min + 2.4 km'); // 20 min + 6 × 2 min easy, 6 × 400 m
    const moved = moveAt(items, '1.s1', -1);
    expect(moved.path).toBe('1.s0');
    expect((moved.items[1] as any).steps[0].kind).toBe('rest');
    const added = addStep(items, '1', s(30));
    expect(added.path).toBe('1.s2');
    items = removeAt(added.items, '1.s2');
    expect((items[1] as any).steps).toHaveLength(2);
    expect(setCount(items, '1', 1)[1]).toMatchObject({ count: 2 }); // at least 2
  });

  it('removes an emptied box, and ungroups a box back to its blocks', () => {
    const items = groupTop(start, [1], 4);
    expect(removeAt(items, '1.s0')).toEqual([start[0], start[2], start[3]]);
    expect(ungroup(groupTop(start, [1, 2], 6), '1')).toEqual(start);
  });

  it('writes repeats out with "between" blocks only between the reps', () => {
    const items: WorkoutItem[] = [{ count: 3, steps: [s(30)], between: [s(60, 'rest')] }];
    expect(flatSteps(items).map((x) => x.seconds)).toEqual([30, 60, 30, 60, 30]);
  });

  it('steps − / + in sensible amounts', () => {
    expect([nextSeconds(60, 1), nextSeconds(120, -1), nextSeconds(120, 1), nextSeconds(1200, -1), nextSeconds(1200, 1), nextSeconds(15, -1)]).toEqual([75, 105, 180, 1140, 1500, 15]);
    expect([nextMetres(400, 1), nextMetres(1000, -1), nextMetres(1000, 1), nextMetres(100, -1)]).toEqual([500, 900, 1250, 100]);
  });
});

describe('Zoned code typed by hand', () => {
  it('turns a code or a pasted link into the Zoned page, any capitals', () => {
    expect(zonedCode('vma-001').link).toBe('https://zoned.run/workout/VMA-001');
    expect(zonedCode('https://zoned.run/workout/TMP-004').code).toBe('TMP-004');
    expect(codeFromLink('https://zoned.run/workout/LR-002')).toBe('LR-002');
    expect(zonedCode('hello').link).toBeUndefined();
  });

  it('shows the code field with the code of the link', () => {
    const html = planFormHtml({ ...emptyDraft(), workout: { items: starterWorkout(), link: 'https://zoned.run/workout/VMA-001' } }, '', 0, []);
    expect(html).toContain('data-wk-code type="text" value="VMA-001"');
    expect(html).toContain('Read more on Zoned ›');
  });
});

describe('workout builder on screen', () => {
  const draft = { ...emptyDraft('2026-12-14'), type: 'Intervals' as const, by: 'time' as const, minutes: '50', workout: { items: groupTop(start, [1, 2], 6) } };

  it('shows "+ Add" for a plan without a workout', () => {
    const html = planFormHtml(emptyDraft(), '', 0, []);
    expect(html).toContain('data-action="wk-start"');
    expect(html).not.toContain('form-section workout');
  });

  it('draws the lane with a repeat box, and an editor under the tapped block', () => {
    let html = planFormHtml(draft, '', 0, []);
    expect(html).toContain('<b>6×</b>');
    expect(html).toContain('data-action="wk-pick" data-path="1.s0"');
    expect(html).not.toContain('wk-editor');
    html = planFormHtml({ ...draft, wk: { sel: '1.s0' } }, '', 0, []);
    expect(html).toContain('class="wk-row is-selected" data-action="wk-pick" data-path="1.s0"');
    expect(html).toContain('<span class="wk-amount">3 min</span>');
  });

  it('in Select mode shows tick boxes and the Repeat bar', () => {
    const html = planFormHtml({ ...draft, workout: { items: start }, wk: { select: true, checked: [1, 2], count: 6 } }, '', 0, []);
    expect(html.match(/class="wk-check is-on"/g)).toHaveLength(2);
    expect(html).toContain('2 selected');
    expect(html).toContain('data-action="wk-group">Repeat</button>');
  });

  it('puts the small bars on the tickets: plan form, Plan list and Today', () => {
    const items = draft.workout.items;
    expect(workoutBarsHtml(items, '#a8331f').match(/<span class="k-/g)).toHaveLength(14); // warm-up, 6 × 2, cool-down
    expect(planFormHtml(draft, '', 0, [])).toContain('class="wk-bars"');
    const plan = { id: 'p', date: '2026-12-14', distance: 0, minutes: 50, type: 'Intervals' as const, workout: { items } };
    const now = new Date(2026, 11, 14, 9).getTime();
    expect(planPageHtml([], [plan], { year: 2026, month: 11, open: true }, now)).toContain('class="wk-bars"');
    expect(todayPageHtml([], [plan], { year: 2026, month: 11, open: false } as any, now)).toContain('class="wk-bars" style="--bar: currentColor"');
  });
});
