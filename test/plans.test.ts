import { describe, expect, it } from 'vitest';
import type { PlannedRun } from '../src/model/plan';
import { applyPlanType, planForDay } from '../src/analysis/plans';
import { buildRun, importFiles } from '../src/import/importRuns';
import { calendarHtml } from '../src/ui/calendar';
import { todayPageHtml } from '../src/ui/todayPage';
import { planFormHtml, planPageHtml } from '../src/ui/planPage';
import outrun2 from './fixtures/outrun-2x.gpx?raw'; // a run on Friday 20 November 2026, 08:15 UTC

const run = buildRun(outrun2, 'a.gpx', 0, 'run-1').run;
const plan = (date: string, extra: Partial<PlannedRun> = {}): PlannedRun => ({ id: 'p-' + date, date, distance: 6, ...extra });
const noon = (y: number, m: number, d: number) => new Date(y, m, d, 12).getTime();

describe('plans and runs', () => {
  it('finds the plan for a day, preferring one that is not skipped', () => {
    const plans = [plan('2026-11-20', { id: 'a', skipped: true }), plan('2026-11-20', { id: 'b' })];
    expect(planForDay(plans, '2026-11-20')?.id).toBe('b');
    expect(planForDay(plans, '2026-11-21')).toBeUndefined();
  });

  it('gives an imported run the type of that day’s plan', () => {
    expect(applyPlanType(run, [plan('2026-11-20', { type: 'Tempo' })]).type).toBe('Tempo');
  });

  it('keeps a type the run already has, and ignores skipped plans', () => {
    expect(applyPlanType({ ...run, type: 'Long' }, [plan('2026-11-20', { type: 'Tempo' })]).type).toBe('Long');
    expect(applyPlanType(run, [plan('2026-11-20', { type: 'Tempo', skipped: true })]).type).toBeUndefined();
  });

  it('applies the plan type while importing', async () => {
    const saved: unknown[] = [];
    const sink = { allRuns: async () => [], addRun: async (r: unknown) => void saved.push(r) };
    const summary = await importFiles([{ name: 'a.gpx', text: async () => outrun2 }], sink, [plan('2026-11-20', { type: 'Easy' })]);
    expect(summary.imported[0].type).toBe('Easy');
  });
});

describe('calendar', () => {
  const base = { runs: [run], plans: [plan('2026-11-24', { type: 'Long' })], now: noon(2026, 10, 22) };

  it('detailed look: runs as filled days, plans as dashed rings, with dates', () => {
    const html = calendarHtml({ ...base, id: 'plan', look: 'detailed', view: { year: 2026, month: 10, open: true } });
    expect(html).toContain('data-action="open-run" data-id="run-1"');
    expect(html).toContain('data-action="edit-plan" data-id="p-2026-11-24"');
    expect(html).toContain('>24</button>');
  });

  it('activity look: no dates and no plans', () => {
    const html = calendarHtml({ ...base, id: 'runs', look: 'activity', view: { year: 2026, month: 10, open: true } });
    expect(html).toContain('cal-dot is-run');
    expect(html).not.toContain('edit-plan');
    expect(html).not.toContain('>24<');
  });

  it('shows a "Today" button only when another month is shown', () => {
    const away = calendarHtml({ ...base, id: 'runs', look: 'activity', view: { year: 2026, month: 8, open: true } });
    const here = calendarHtml({ ...base, id: 'runs', look: 'activity', view: { year: 2026, month: 10, open: true } });
    expect(away).toContain('data-action="cal-today" data-cal="runs"');
    expect(here).not.toContain('cal-today');
  });

  it('folded: shows only this week and its km', () => {
    const html = calendarHtml({ ...base, id: 'today', look: 'detailed', view: { year: 2026, month: 10, open: false } });
    expect(html.match(/cal-cell/g)).toHaveLength(7);
    expect(html).toContain('This week');
    expect(html).toContain('0.50 km');
  });
});

describe('Today page', () => {
  it('shows today’s plan with Import and Skip', () => {
    const html = todayPageHtml([], [plan('2026-11-22', { type: 'Easy' })], { year: 2026, month: 10, open: false }, noon(2026, 10, 22));
    expect(html).toContain('Planned today');
    expect(html).toContain('Easy run');
    expect(html).toContain('data-action="skip"');
  });

  it('shows "Done" once a run on that day exists', () => {
    const html = todayPageHtml([run], [plan('2026-11-20')], { year: 2026, month: 10, open: false }, noon(2026, 10, 20));
    expect(html).toContain('<strong>Done</strong> · 0.50 km at 5:00/km');
    expect(html).not.toContain('data-action="skip"');
  });

  it('shows Undo for a skipped plan, and a rest day without a plan', () => {
    const skipped = todayPageHtml([], [plan('2026-11-22', { skipped: true })], { year: 2026, month: 10, open: false }, noon(2026, 10, 22));
    expect(skipped).toContain('data-action="unskip"');
    const rest = todayPageHtml([], [], { year: 2026, month: 10, open: false }, noon(2026, 10, 22));
    expect(rest).toContain('Rest day');
  });
});

describe('Plan page', () => {
  it('lists upcoming plans only', () => {
    const plans = [plan('2026-11-21'), plan('2026-11-23', { type: 'Tempo' }), plan('2026-11-30', { distance: 12.5 })];
    const html = planPageHtml([], plans, { year: 2026, month: 10, open: true }, noon(2026, 10, 22));
    expect(html.match(/class="card plan-row/g)).toHaveLength(2);
    expect(html).toContain('Tomorrow');
    expect(html).toContain('12.5 km');
  });

  it('form: keeps typed values, shows errors, offers delete only when editing', () => {
    const fresh = planFormHtml({ date: '2026-11-23', distance: '', type: '' }, 'Please enter a distance');
    expect(fresh).toContain('Plan a run');
    expect(fresh).toContain('role="alert"');
    expect(fresh).not.toContain('delete-plan');
    const editing = planFormHtml({ id: 'x', date: '2026-11-23', distance: '6.5', type: 'Long' });
    expect(editing).toContain('value="6.5"');
    expect(editing).toContain('value="Long" checked');
    expect(editing).toContain('delete-plan');
  });
});

describe('calendar: tap a free day to plan', () => {
  it('empty days from today on can be tapped, past empty days cannot', () => {
    const html = calendarHtml({ id: 'plan', look: 'detailed', view: { year: 2026, month: 10, open: true }, runs: [], plans: [], now: noon(2026, 10, 22) });
    expect(html).toContain('data-action="new-plan-on" data-date="2026-11-22"');
    expect(html).toContain('data-action="new-plan-on" data-date="2026-11-30"');
    expect(html).not.toContain('data-date="2026-11-21"');
  });
});
