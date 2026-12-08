// The drawing kit (src/ui/art.ts) and where it shows up: Today's card, behind the Settings switch.

import { describe, expect, it } from 'vitest';
import type { PlannedRun } from '../src/model/plan';
import { buildRun } from '../src/import/importRuns';
import { confetti, flagFriend, miniFlag, pathEnd, runner, sheetTwinkles } from '../src/ui/art';
import { calendarHtml } from '../src/ui/calendar';
import { postcardHtml } from '../src/ui/runsPage';
import { addedSheetHtml } from '../src/ui/addedSheet';
import { planPageHtml } from '../src/ui/planPage';
import { todayPageHtml } from '../src/ui/todayPage';
import { settingsPageHtml } from '../src/ui/settingsPage';
import outrun2 from './fixtures/outrun-2x.gpx?raw'; // a run on Friday 20 November 2026

const run = buildRun(outrun2, 'a.gpx', 0, 'run-1').run;
const plan = (date: string, extra: Partial<PlannedRun> = {}): PlannedRun => ({ id: 'p-' + date, date, distance: 6, ...extra });
const noon = (y: number, m: number, d: number) => new Date(y, m, d, 12).getTime();
const view = { year: 2026, month: 10, open: false };

describe('drawing kit', () => {
  it('draws the runner as a hidden-from-screen-readers SVG with a coloured head', () => {
    const svg = runner('run', 'var(--easy)');
    expect(svg.startsWith('<svg class="art" viewBox="0 0 120 140" aria-hidden="true"')).toBe(true);
    expect(svg).toContain('fill: var(--easy)');
    expect(svg.endsWith('</svg>')).toBe(true);
  });

  it('has a pose for every kind of day', () => {
    for (const pose of ['run', 'warm', 'done', 'rest', 'wave'] as const) expect(runner(pose, '#fff')).toContain('<circle');
    expect(runner('rest', '#fff')).toContain('>z</text>'); // sleepy
    expect(runner('done', '#fff')).toContain(' Z" fill="#111111"'); // open, happy mouth
  });

  it('draws the flag friend in marigold, and confetti in the given colours', () => {
    expect(flagFriend()).toContain('fill: var(--event)');
    const c = confetti(['red', 'blue']);
    expect(c).toContain('stroke: red');
    expect(c).toContain('stroke: blue');
  });
});

describe('drawings on Today', () => {
  it('stay hidden unless the setting is on', () => {
    const html = todayPageHtml([], [plan('2026-11-22', { type: 'Easy' })], view, noon(2026, 10, 22));
    expect(html).not.toContain('class="art');
    expect(html).not.toContain('has-art');
  });

  it('put a warming-up runner with a white head on the tear line of a planned run', () => {
    const html = todayPageHtml([], [plan('2026-11-22', { type: 'Easy' })], view, noon(2026, 10, 22), false, true);
    expect(html).toMatch(/<div class="hero-tear" aria-hidden="true"><span><\/span><svg class="art art-runner"/);
    expect(html).toContain('fill: #ffffff');
    expect(html).not.toContain('art-confetti');
  });

  it('celebrate a finished run with confetti, a cheering runner and the flag', () => {
    const html = todayPageHtml([run], [plan('2026-11-20')], view, noon(2026, 10, 20), false, true);
    expect(html).toContain('art-confetti');
    expect(html).toContain('art-runner-done');
    expect(html).toContain('art-flag');
    expect(html).toContain('<strong>Done</strong> · 0.50 km'); // the existing button stays
  });

  it('wave when the run was skipped, and laze on a rest day', () => {
    const skipped = todayPageHtml([], [plan('2026-11-22', { skipped: true })], view, noon(2026, 10, 22), false, true);
    expect(skipped).toContain('art-runner');
    expect(skipped).toContain('data-action="unskip"');
    const rest = todayPageHtml([], [], view, noon(2026, 10, 22), false, true);
    expect(rest).toContain('hero hero-rest has-art');
    expect(rest).toContain('art art-corner');
    expect(rest).toContain('Rest day');
  });
});

describe('Settings switches', () => {
  it('has the trail on and the drawings off unless changed', () => {
    expect(settingsPageHtml({ zone: 400, runCount: 0, planCount: 0 })).toContain('id="plan-trail" class="switch" checked');
    expect(settingsPageHtml({ zone: 400, runCount: 0, planCount: 0, planTrail: false })).toContain('id="plan-trail" class="switch">');
  });

  it('is off unless turned on', () => {
    expect(settingsPageHtml({ zone: 400, runCount: 0, planCount: 0 })).toContain('id="drawings" class="switch">');
    expect(settingsPageHtml({ zone: 400, runCount: 0, planCount: 0, drawings: true })).toContain('id="drawings" class="switch" checked');
  });
});

describe('postcards with drawings', () => {
  it('finds where a route drawing ends', () => {
    expect(pathEnd('M1 2 L3.5 4 L10.2 -3')).toEqual([10.2, -3]);
    expect(pathEnd('')).toBeUndefined();
  });

  it('put a tiny flag at the end of the route, only when drawings are on', () => {
    expect(postcardHtml(run)).not.toContain('art-miniflag');
    const card = postcardHtml(run, true);
    expect(card).toContain('<g class="art-miniflag">');
    const [x, y] = pathEnd(card.match(/<path d="([^"]+)"/)![1])!;
    expect(card).toContain(miniFlag(x, y)); // standing on the last point
  });
});

describe('Run added! sheet', () => {
  it('shows the run, a way to open it and to close the sheet', () => {
    const html = addedSheetHtml(run, undefined, noon(2026, 10, 20));
    expect(html).toContain('Run added!');
    expect(html).toContain('0.50<span> km</span>'); // the km is the big number
    expect(html).toContain('sheet-confetti'); // twinkles around it
    expect(html).not.toContain('sheet-grip'); // no swipe-down stripe
    expect(html).not.toContain('art-runner'); // no figure or flag any more
    expect(html).not.toContain('<ellipse');
    expect(html).toContain(`data-action="open-run" data-id="${run.id}"`);
    expect(html.match(/data-action="close-added"/g)).toHaveLength(2); // backdrop + Close
    expect(html).not.toContain('added-plan');
  });

  it('says when the run was the plan for that day', () => {
    const today = addedSheetHtml(run, plan('2026-11-20'), new Date(run.startTime!).getTime());
    expect(today).toContain('That was today’s plan');
    const later = addedSheetHtml(run, plan('2026-11-20'), noon(2026, 10, 25));
    expect(later).toContain('That was the plan for Fri 20 Nov');
  });
});

describe('Plan as a trail map', () => {
  const plans = [
    plan('2026-11-22', { id: 'a', type: 'Easy' }), // Sunday = today
    plan('2026-11-24', { id: 'b', type: 'Intervals' }),
    plan('2026-11-26', { id: 'c', type: 'Tempo' }),
    plan('2026-11-29', { id: 'd', type: 'Long', distance: 14 }),
  ];
  const now = noon(2026, 10, 22);

  it('is only used with its own switch on', () => {
    expect(planPageHtml([], plans, { ...view, open: true }, now)).not.toContain('plan-trail');
    expect(planPageHtml([], plans, { ...view, open: true }, now, true)).toContain('class="plan-trail"');
  });

  it('shows the runner on the lanes only when the drawings are on too', () => {
    expect(planPageHtml([], plans, { ...view, open: true }, now, true)).not.toContain('trail-runner');
    expect(planPageHtml([], plans, { ...view, open: true }, now, true, true)).toContain('trail-runner');
  });

  it('keeps every plan as a ticket that opens the plan form, with a dot on the path', () => {
    const html = planPageHtml([], plans, { ...view, open: true }, now, true);
    for (const id of ['a', 'b', 'c', 'd']) expect(html).toContain(`data-action="edit-plan" data-id="${id}"`);
    expect(html.match(/class="trail-dot"/g)).toHaveLength(4);
    expect(html).toContain('In 2 days · <span class="ticket-type-inline">Intervals</span>');
    expect(html).toContain('<svg class="trail-path"');
  });

  it('has one lane per week and no flag on it', () => {
    const html = planPageHtml([], plans, { ...view, open: true }, now, true);
    expect(html.match(/class="trail-lane"/g)).toHaveLength(2); // this week + next week
    expect(html).not.toContain('art-flag');
    expect(html.match(/trail-piece is-planned/g)).toHaveLength(4);
  });

  it('draws the same path every time (random, but from a fixed seed)', () => {
    const a = planPageHtml([], plans, { ...view, open: true }, now, true);
    const b = planPageHtml([], plans, { ...view, open: true }, now, true);
    expect(a).toBe(b);
  });

  it('leaves more room for more days between two plans', () => {
    const html = planPageHtml([], plans, { ...view, open: true }, now, true);
    const tops = [...html.matchAll(/class="trail-dot" style="left: [\d.]+%; top: (\d+)px/g)].map((m) => Number(m[1]));
    // next week: Tue → Thu is 2 days, Thu → Sun is 3 days
    expect(tops[3] - tops[2]).toBeGreaterThan(tops[2] - tops[1]);
  });
});

describe('Twinkles, Done today, week bar (2026-12-08)', () => {
  it('draws twinkles (soft four-point stars) in the given colours', () => {
    const c = confetti(['red', 'blue']);
    expect(c.match(/<path/g)).toHaveLength(7);
    expect(c).toContain('fill: red');
    expect(c).toContain('stroke-linejoin="round"'); // rounded tips
    expect(sheetTwinkles(['red']).match(/<path/g)!.length).toBeGreaterThan(10);
  });

  it('says "Done today" on today\'s ticket once the run is imported', () => {
    const today = new Date(run.startTime!).getTime();
    const before = todayPageHtml([], [plan('2026-11-20')], view, today);
    expect(before).toContain('Planned today');
    const after = todayPageHtml([run], [plan('2026-11-20')], view, today);
    expect(after).toContain('Done today');
    expect(after).not.toContain('Planned today');
  });

  it('shows the week bar under Today\'s week calendar: runs solid, plans still to do soft', () => {
    const now = new Date(run.startTime!).getTime(); // Friday 20 November
    const plans = [plan('2026-11-20', { type: 'Easy' }), plan('2026-11-22', { id: 'x', type: 'Long', distance: 12 })];
    const html = calendarHtml({ id: 'today', look: 'detailed', view, runs: [run], plans, now });
    expect(html).toContain('week-bar');
    expect(html.match(/class="trail-piece"/g)).toHaveLength(1); // the run
    expect(html.match(/trail-piece is-planned/g)).toHaveLength(1); // Sunday's plan (Friday's is done)
    expect(html).toContain('flex: 12; background: var(--long)');
    // Not on the month view, not on Plan, and not for an empty week.
    expect(calendarHtml({ id: 'today', look: 'detailed', view: { ...view, open: true }, runs: [run], plans, now })).not.toContain('week-bar');
    expect(calendarHtml({ id: 'plan', look: 'detailed', view, runs: [run], plans, now })).not.toContain('week-bar');
    expect(calendarHtml({ id: 'today', look: 'detailed', view, runs: [], plans: [], now })).not.toContain('week-bar');
  });
});
