// Swims (2026-12-11): planned like runs, logged by hand, kept apart from running km.
import { describe, expect, it } from 'vitest';
import type { PlannedRun } from '../src/model/plan';
import type { Run } from '../src/model/run';
import { movePlan, planForDay, plansByWeek } from '../src/analysis/plans';
import { buildRun, findDuplicate } from '../src/import/importRuns';
import { calendarHtml } from '../src/ui/calendar';
import { formatPlanTotalWithSwims, swimAmount, swimFacts } from '../src/ui/format';
import { comingUpHtml, planFormHtml, emptyDraft } from '../src/ui/planPage';
import { runsPageHtml } from '../src/ui/runsPage';
import { newSwimDraft, swimDetailHtml, swimFormHtml, swimFromDraft } from '../src/ui/swimPage';
import { todayPageHtml } from '../src/ui/todayPage';
import outrun2 from './fixtures/outrun-2x.gpx?raw'; // a run on Friday 20 November 2026

const run = buildRun(outrun2, 'a.gpx', 0, 'run-1').run;
const noon = (y: number, m: number, d: number) => new Date(y, m, d, 12).getTime();
const plan = (date: string, extra: Partial<PlannedRun> = {}): PlannedRun => ({ id: 'p-' + date, date, distance: 6, ...extra });
const swimPlan = (date: string, extra: Partial<PlannedRun> = {}) => plan(date, { id: 's-' + date, distance: 0, minutes: 60, type: 'Swim', ...extra });
const draft = { date: '2026-11-20', minutes: '60', metres: '1500', name: '', note: '' };
const swim = swimFromDraft(draft, 'swim-1', 0) as Run;

describe('logging a swim', () => {
  it('makes a swim without points, at noon on that day', () => {
    expect(swim.type).toBe('Swim');
    expect(swim.source).toBe('manual');
    expect(swim.segments).toEqual([]);
    expect(swim.startTime).toBe(noon(2026, 10, 20));
    expect(swim.stats).toEqual({ distance: 1500, duration: 3600 });
  });

  it('needs a date and a time or distance', () => {
    expect(swimFromDraft({ ...draft, date: '' }, 'x')).toBe('Please choose a date.');
    expect(swimFromDraft({ ...draft, minutes: '', metres: '' }, 'x')).toMatch(/how long/);
    expect(typeof swimFromDraft({ ...draft, metres: '' }, 'x')).toBe('object'); // distance is optional
  });

  it('keeps the id and import time when editing', () => {
    const edited = swimFromDraft({ ...draft, minutes: '45' }, 'new-id', 99, { ...swim, importedAt: 5 }) as Run;
    expect(edited.id).toBe('swim-1');
    expect(edited.importedAt).toBe(5);
    expect(edited.stats.duration).toBe(2700);
  });

  it('fills in a new swim from the plan for that day', () => {
    expect(newSwimDraft('2026-11-20', swimPlan('2026-11-20', { name: 'Pool' }))).toMatchObject({ minutes: '60', name: 'Pool' });
    expect(newSwimDraft('2026-11-20', swimPlan('2026-11-20', { minutes: undefined, distance: 1.5 })).metres).toBe('1500');
  });

  it('shows time, distance and pace per 100 m', () => {
    expect(swimAmount(swim)).toEqual({ num: '60', unit: 'min' });
    expect(swimFacts(swim)).toBe('1500 m · 4:00/100 m');
    expect(swimAmount({ ...swim, stats: { distance: 1500 } })).toEqual({ num: '1500', unit: 'm' });
    const html = swimDetailHtml(swim);
    expect(html).toContain('Friday swim');
    expect(html).toContain('4:00');
    expect(html).toContain('min/100 m');
  });

  it('has a form with time, optional distance, date and note', () => {
    const html = swimFormHtml({ ...draft, id: 'swim-1' });
    expect(html).toContain('Edit swim');
    expect(html).toContain('name="metres"');
    expect(html).toContain('Delete this swim');
    expect(swimFormHtml(draft, 'Oops')).toContain('Oops');
  });

  it('is never a duplicate of an imported file', () => {
    expect(findDuplicate({ ...run, startTime: swim.startTime }, [swim])).toBeUndefined();
  });
});

describe('swims next to runs', () => {
  it('keeps planned swims and runs apart', () => {
    const plans = [plan('2026-11-20'), swimPlan('2026-11-20')];
    expect(planForDay(plans, '2026-11-20')?.type).toBeUndefined();
    expect(planForDay(plans, '2026-11-20', true)?.type).toBe('Swim');
  });

  it('only swaps a moved plan with one of the same kind', () => {
    const plans = [plan('2026-11-20'), swimPlan('2026-11-21')];
    expect(movePlan(plans, 'p-2026-11-20', '2026-11-21')).toHaveLength(1); // run onto a swim day: no swap
  });

  it('counts swims apart from the km', () => {
    const [week] = plansByWeek([plan('2026-11-16', { distance: 8 }), swimPlan('2026-11-18'), swimPlan('2026-11-20')]);
    expect(week.km).toBe(8);
    expect(week.minutes).toBe(0);
    expect(week.swims).toBe(2);
    expect(formatPlanTotalWithSwims(8, 0, 2)).toBe('8 km · 2 swims');
    expect(formatPlanTotalWithSwims(0, 0, 1)).toBe('1 swim');
  });

  it('shows "1 of 2 swims" under the week calendar, without adding swim metres to the km', () => {
    const view = { year: 2026, month: 10, open: false, week: 0 };
    const html = calendarHtml({ id: 'today', look: 'detailed', view, runs: [swim], plans: [swimPlan('2026-11-18'), swimPlan('2026-11-20')], now: noon(2026, 10, 20) });
    expect(html).toContain('0.00 km · 1 of 2 swims');
  });

  it('shows a planned swim on Today with a "Log swim" button', () => {
    const view = { year: 2026, month: 10, open: false, week: 0 };
    const html = todayPageHtml([], [swimPlan('2026-11-20')], view, noon(2026, 10, 20));
    expect(html).toContain('data-action="log-swim"');
    expect(html).toContain('Swim');
    expect(html).not.toContain('Import run');
  });

  it('shows a run and a swim on the same day as two cards', () => {
    const view = { year: 2026, month: 10, open: false, week: 0 };
    const html = todayPageHtml([swim], [plan('2026-11-20')], view, noon(2026, 10, 20));
    expect(html.match(/class="hero hero-ticket/g)).toHaveLength(2);
    expect(html).toContain('Done</strong> · 60 min');
  });

  it('counts swims in Coming up', () => {
    const html = comingUpHtml([], [plan('2026-11-21', { distance: 14 }), swimPlan('2026-11-22')], noon(2026, 10, 20));
    expect(html).toContain('14 km · 1 swim');
  });

  it('lists a swim on Runs as an envelope without a route, and leaves it out of the km', () => {
    const html = runsPageHtml([swim, run], noon(2026, 10, 24));
    expect(html).toContain('1 run · ');
    expect(html).toContain(' · 1 swim');
    expect(html).toContain('<strong>60</strong> min');
    expect(html).toContain('<path d=""/>'); // empty space where a run has its route
    expect(html).toContain('+ Swim');
  });

  it('offers Swim in the plan form', () => {
    expect(planFormHtml(emptyDraft('2026-11-20'))).toContain('value="Swim"');
  });
});

describe('swims in the week bar under Today’s calendar and the trail lanes (2026-12-11)', () => {
  const monday = new Date(2026, 10, 16);
  it('counts a swim by time with the 30 min ≈ 4 km guess, an hour when only metres are known', async () => {
    const { weekPieces } = await import('../src/ui/planTrail');
    const pieces = weekPieces([swim], [swimPlan('2026-11-18', { minutes: 45 }), swimPlan('2026-11-19', { minutes: undefined, distance: 1.5 })], monday);
    expect(pieces.map((p) => p.km)).toEqual([8, 6, 8]); // logged 60 min, planned 45 min, planned 1.5 km = 1 h
    expect(pieces[0].done).toBe(true);
  });
  it('does not mark a planned swim done because of a run that day', async () => {
    const { weekPieces } = await import('../src/ui/planTrail');
    const pieces = weekPieces([run], [swimPlan('2026-11-20')], monday);
    expect(pieces.filter((p) => !p.done)).toHaveLength(1);
  });
});

describe('swims in the charts (2026-12-11)', () => {
  const now = noon(2026, 10, 24);
  const noDistance = { ...swim, id: 'swim-2', stats: { distance: 0, duration: 1800 } };
  it('adds swims as blocks to the weekly chart, with a dot when the distance is unknown', () => {
    const km = runsPageHtml([swim, noDistance], now, 'distance');
    expect(km.match(/class="stack-block"/g)).toHaveLength(1); // only the swim with metres
    expect(km).toContain('stack-more');
    const time = runsPageHtml([swim, noDistance], now, 'time');
    expect(time.match(/class="stack-block"/g)).toHaveLength(2);
    expect(time).not.toContain('stack-more');
  });
  it('counts swims in this year’s chart and in the 18 weeks', async () => {
    const { statsSlidesHtml } = await import('../src/ui/statsPage');
    const [year, weeks] = statsSlidesHtml([swim, noDistance, run], now);
    expect(year).toContain('1 run · 2 swims');
    expect(year).toContain('stack-more'); // the swim without metres: a dot after the distance bar
    expect(year).toContain('Swim</span>'); // in the colour key
    expect(weeks).toContain('<strong class="slide-total">1</strong> active day'); // swim and run on the same day
  });
  it('calls the tab "Done"', () => {
    expect(runsPageHtml([run], now)).toContain('<h1>Done</h1>');
  });
  it('puts the stats next to the weekly chart: four slides with dots, one shown, no Stats button', () => {
    const html = runsPageHtml([run, swim], now, 'distance', 2);
    expect(html).toContain('data-pager aria-label="Last 18 weeks"'); // only the shown slide is on the page
    expect(html.match(/class="pager-dot[ "]/g)).toHaveLength(4);
    expect(html).toContain('pager-dot is-active" data-action="stats-slide" data-i="2"');
    expect(runsPageHtml([run], now, 'distance', 3)).toContain('Personal bests');
    expect(html).not.toContain('open-stats');
  });
});
