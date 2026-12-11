import { describe, expect, it } from 'vitest';
import type { PlannedRun } from '../src/model/plan';
import { applyPlan, planForDay } from '../src/analysis/plans';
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
    expect(applyPlan(run, [plan('2026-11-20', { type: 'Tempo' })]).type).toBe('Tempo');
  });

  it('keeps a type the run already has, and ignores skipped plans', () => {
    expect(applyPlan({ ...run, type: 'Long' }, [plan('2026-11-20', { type: 'Tempo' })]).type).toBe('Long');
    expect(applyPlan(run, [plan('2026-11-20', { type: 'Tempo', skipped: true })]).type).toBeUndefined();
  });

  it('gives an imported run the name of that day’s plan (2026-12-10)', () => {
    expect(applyPlan(run, [plan('2026-11-20', { name: 'Park loop' })]).name).toBe('Park loop');
    expect(applyPlan({ ...run, name: 'Morning Run' }, [plan('2026-11-20', { name: 'Park loop' })]).name).toBe('Park loop'); // the plan's name wins over the file's
    expect(applyPlan({ ...run, name: 'Morning Run' }, [plan('2026-11-20')]).name).toBe('Morning Run'); // no plan name: keep the file's
    expect(applyPlan(run, [plan('2026-11-20', { name: 'Park loop', skipped: true })]).name).toBe(run.name);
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
    expect(html).toContain('<strong>Done</strong> · 0.50 km</span>');
    expect(html).not.toContain('km at 5:00/km'); // no pace on the ticket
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
    const fresh = planFormHtml({ date: '2026-11-23', distance: '', by: 'km', minutes: '', name: '', type: '' }, 'Please enter a distance');
    expect(fresh).toContain('Plan an activity');
    expect(fresh).toContain('role="alert"');
    expect(fresh).not.toContain('delete-plan');
    const editing = planFormHtml({ id: 'x', date: '2026-11-23', distance: '6.5', by: 'km', minutes: '', name: '', type: 'Long' });
    expect(editing).toContain('value="6.5"');
    expect(editing).toContain('value="Long" checked');
    expect(editing).toContain('<span class="type-name">Intervals</span>');
    expect(editing).toContain('<span class="type-name">None</span>');
    expect(editing).toContain('delete-plan');
  });
});

describe('calendar: tap a free day to plan', () => {
  it('empty days from today on can be tapped, past empty days cannot', () => {
    const html = calendarHtml({ id: 'plan', look: 'detailed', view: { year: 2026, month: 10, open: true }, runs: [], plans: [], now: noon(2026, 10, 22) });
    const free = (day: string) => new RegExp(`data-date="${day}"[^>]*data-action="new-plan-on"`).test(html);
    expect(free('2026-11-22')).toBe(true);
    expect(free('2026-11-30')).toBe(true);
    expect(free('2026-11-21')).toBe(false);
  });
});

describe('plans per week and moving plans', () => {
  it('groups plans by week (Monday first) with planned km, skipped not counted', async () => {
    const { plansByWeek } = await import('../src/analysis/plans');
    const weeks = plansByWeek([
      plan('2026-12-14', { distance: 8 }), // Monday
      plan('2026-12-08', { distance: 5 }),
      plan('2026-12-13', { distance: 10 }), // Sunday, same week as the 8th
      plan('2026-12-10', { distance: 4, skipped: true }),
    ]);
    expect(weeks.map((w) => w.plans.length)).toEqual([3, 1]);
    expect(weeks.map((w) => w.km)).toEqual([15, 8]);
  });

  it('moving to a free day changes only that plan', async () => {
    const { movePlan } = await import('../src/analysis/plans');
    const plans = [plan('2026-12-08', { skipped: true })];
    expect(movePlan(plans, 'p-2026-12-08', '2026-12-09')).toEqual([{ ...plans[0], date: '2026-12-09', skipped: false }]);
    expect(movePlan(plans, 'p-2026-12-08', '2026-12-08')).toEqual([]);
  });

  it('moving onto another plan swaps the two days', async () => {
    const { movePlan } = await import('../src/analysis/plans');
    const plans = [plan('2026-12-08', { distance: 5 }), plan('2026-12-09', { distance: 12 })];
    const saved = movePlan(plans, 'p-2026-12-08', '2026-12-09');
    expect(saved.map((p) => [p.id, p.date])).toEqual([
      ['p-2026-12-08', '2026-12-09'],
      ['p-2026-12-09', '2026-12-08'],
    ]);
  });

  it('Plan page shows week headers with km, and plans can be dragged', () => {
    const plans = [plan('2026-11-23', { distance: 6 }), plan('2026-11-25', { distance: 4.5 }), plan('2026-12-02', { distance: 10 })];
    const html = planPageHtml([], plans, { year: 2026, month: 10, open: true }, noon(2026, 10, 22)); // Sunday 22 Nov
    expect(html).toContain('<strong>Next week</strong><span class="muted small">10.5 km</span>');
    expect(html).toContain('<strong>30 Nov – 6 Dec</strong><span class="muted small">10 km</span>');
    expect(html).toContain('data-drag-plan="p-2026-11-23"');
  });
});

describe('Plan page as tickets', () => {
  it('each planned run is a ticket with a stub, tear line and type; the calendar is sticky', () => {
    const html = planPageHtml([], [plan('2026-11-23', { type: 'Tempo' }), plan('2026-11-24')], { year: 2026, month: 10, open: true }, noon(2026, 10, 22));
    expect(html.match(/plan-ticket/g)).toHaveLength(2);
    expect(html).toContain('class="ticket-tear"');
    expect(html).toContain('<span class="ticket-type">Tempo</span>');
    expect(html.match(/ticket-type/g)).toHaveLength(1); // no type → no label
    expect(html).toContain('cal-sticky');
  });
});

describe('folded calendar: browsing weeks', () => {
  const now = noon(2026, 10, 22); // Sunday 22 Nov
  const view = (week: number) => ({ year: 2026, month: 10, open: false, week });

  it('shows the week that is asked for, with arrows and a Today button', () => {
    const next = calendarHtml({ id: 'plan', look: 'detailed', view: view(1), runs: [], plans: [plan('2026-11-24', { distance: 7 })], now });
    expect(next).toContain('Next week');
    expect(next).toContain('data-date="2026-11-23"');
    expect(next).toContain('7 km planned');
    expect(next).toContain('data-action="cal-next"');
    expect(next).toContain('data-action="cal-today"');
  });

  it('labels other weeks by their dates, and this week has no Today button', () => {
    expect(calendarHtml({ id: 'today', look: 'detailed', view: view(-1), runs: [], plans: [], now })).toContain('Last week');
    expect(calendarHtml({ id: 'today', look: 'detailed', view: view(2), runs: [], plans: [], now })).toContain('30 Nov – 6 Dec');
    expect(calendarHtml({ id: 'today', look: 'detailed', view: view(0), runs: [], plans: [], now })).not.toContain('cal-today');
  });
});

describe('plan form', () => {
  const now = noon(2026, 10, 22);
  it('shows a live ticket preview, 14 day chips with the chosen day selected, and quick distances', async () => {
    const { planPreviewHtml } = await import('../src/ui/planPage');
    const others = [plan('2026-11-24', { type: 'Tempo', id: 'other' })];
    const html = planFormHtml({ date: '2026-11-23', distance: '7.5', by: 'km', minutes: '', name: '', type: 'Easy' }, '', now, others);
    expect(html.match(/data-action="pick-date"/g)).toHaveLength(14);
    expect(html).toContain('class="day-chip is-selected" data-action="pick-date" data-date="2026-11-23"');
    expect(html).toContain('already has a planned activity');
    expect(html).toContain('data-km="21.1"');
    // km on the coloured stub, the date once in the white part, then a relative day
    expect(html).toContain('<span class="stub-km">7.5</span>');
    const preview = planPreviewHtml({ date: '2026-11-23', distance: '10', by: 'km', minutes: '', name: '', type: 'Long' }, now);
    expect(preview).toContain('<span class="ticket-date">Mon 23 November</span>');
    expect(preview).toContain('Tomorrow');
    expect(preview.match(/23/g)).toHaveLength(1);
    expect(planPreviewHtml({ date: '2026-11-23', distance: '', by: 'km', minutes: '', name: '', type: '' }, now)).toContain('<span class="stub-km">–</span>');
    expect(planPreviewHtml({ date: '2026-11-28', distance: '5', by: 'km', minutes: '', name: '', type: '' }, now)).toContain('In 6 days');
    expect(planPreviewHtml({ date: '', distance: '10', by: 'km', minutes: '', name: '', type: '' }, now)).toContain('Pick a day');
  });
});

describe('ticket without a type', () => {
  it('keeps the stub white with plum text until a type is chosen', async () => {
    const { planPreviewHtml } = await import('../src/ui/planPage');
    const none = planPreviewHtml({ date: '', distance: '', by: 'km', minutes: '', name: '', type: '' }, noon(2026, 10, 22));
    expect(none).toContain('--c: var(--card); --on: var(--heading)');
    expect(none).toContain('Pick a day');
    expect(planPreviewHtml({ date: '', distance: '', by: 'km', minutes: '', name: '', type: 'Tempo' }, noon(2026, 10, 22))).toContain('--c: var(--tempo)');
  });
});

describe('Today: coming up', () => {
  it('lists planned runs from tomorrow up to 7 days ahead, as tickets, with their km', async () => {
    const plans = [
      plan('2026-11-22', { distance: 5 }), // today: the big card, not in this list
      plan('2026-11-23', { distance: 6, type: 'Easy' }),
      plan('2026-11-29', { distance: 14, type: 'Long' }), // 7 days ahead: included
      plan('2026-11-30', { distance: 8 }), // 8 days ahead: not
      plan('2026-11-25', { distance: 7, skipped: true }), // skipped: not
    ];
    const html = todayPageHtml([], plans, { year: 2026, month: 10, open: false }, noon(2026, 10, 22));
    const coming = html.slice(html.indexOf('Coming up'));
    expect(coming.match(/plan-ticket/g)).toHaveLength(2);
    expect(coming).toContain('20 km');
    expect(coming).not.toContain('p-2026-11-30');
  });

  it('says so when nothing is planned', () => {
    const html = todayPageHtml([], [], { year: 2026, month: 10, open: false }, noon(2026, 10, 22));
    expect(html).toContain('Nothing planned for the next 7 days');
  });
});

describe('calendar: planned days and swiping', () => {
  it('planned days carry the full type colour (bright ring), and the calendar says which one it is', () => {
    const html = calendarHtml({ id: 'plan', look: 'detailed', view: { year: 2026, month: 10, open: true }, runs: [], plans: [plan('2026-11-24', { type: 'Intervals' })], now: noon(2026, 10, 22) });
    expect(html).toContain('is-plan" style="--c: var(--intervals)"');
    expect(html).toContain('data-cal-id="plan"');
  });
});
