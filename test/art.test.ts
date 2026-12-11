// The drawing kit (src/ui/art.ts) and where it shows up: Today's card, behind the Settings switch.

import { describe, expect, it } from 'vitest';
import type { PlannedRun } from '../src/model/plan';
import { buildRun } from '../src/import/importRuns';
import { confetti, flagFriend, pathEnd, runner, sheetTwinkles } from '../src/ui/art';
import { calendarHtml } from '../src/ui/calendar';
import { confettiColors } from '../src/ui/colors';
import { postcardHtml } from '../src/ui/runsPage';
import { addedSheetHtml } from '../src/ui/addedSheet';
import { comingUpHtml, draftFor, planFormHtml, planPageHtml, planPreviewHtml } from '../src/ui/planPage';
import { formatPlanTotal } from '../src/ui/format';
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

  it('show no runner or flag (removed on 2026-12-08), on any kind of day', () => {
    const planned = todayPageHtml([], [plan('2026-11-22', { type: 'Easy' })], view, noon(2026, 10, 22), false, true);
    const skipped = todayPageHtml([], [plan('2026-11-22', { skipped: true })], view, noon(2026, 10, 22), false, true);
    const rest = todayPageHtml([], [], view, noon(2026, 10, 22), false, true);
    for (const html of [planned, skipped, rest]) {
      expect(html).not.toContain('class="art');
      expect(html).not.toContain('art-confetti');
    }
    expect(rest).toContain('Rest day');
    expect(skipped).toContain('data-action="unskip"');
  });

  it('put twinkles on the ticket once the run is done, and keep the Done button', () => {
    const html = todayPageHtml([run], [plan('2026-11-20')], view, noon(2026, 10, 20), false, true);
    expect(html).toContain('art-confetti');
    expect(html).not.toContain('art-runner');
    expect(html).not.toContain('art-flag');
    expect(html).toContain('<strong>Done</strong> · 0.50 km');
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

describe('postcards', () => {
  it('finds where a route drawing ends', () => {
    expect(pathEnd('M1 2 L3.5 4 L10.2 -3')).toEqual([10.2, -3]);
    expect(pathEnd('')).toBeUndefined();
  });

  it('have no flag on the route any more', () => {
    expect(postcardHtml(run)).not.toContain('art-miniflag');
  });

  it('are half a ticket in the run colour inside a white envelope (2026-12-10)', () => {
    const html = postcardHtml({ ...run, type: 'Tempo', name: undefined });
    expect(html).toContain('style="--c: var(--tempo); --on: #ffffff"');
    expect(html.indexOf('postcard-ticket')).toBeLessThan(html.indexOf('postcard-envelope'));
    expect(html).toMatch(/postcard-ticket">\s*<span class="postmark">/); // date + route on the ticket
    expect(html).toMatch(/postcard-envelope">\s*<span class="postcard-km"><strong>/); // km on the envelope
    expect(html).not.toContain('postcard-name');
  });

  it('use the name as the title when there is one', () => {
    const html = postcardHtml({ ...run, name: 'Park loop' });
    expect(html).toMatch(/postcard-envelope">\s*<span class="postcard-name">Park loop<\/span>/);
    expect(html).not.toContain('postcard-km');
  });
});

describe('Run added! sheet', () => {
  it('shows the run, a way to open it and to close the sheet', () => {
    const html = addedSheetHtml(run, undefined, noon(2026, 10, 20));
    expect(html).toContain('Run added!');
    expect(html).toMatch(/<h2>Run added!<\/h2>\s*<p class="muted">Fri 20 Nov · <strong class="added-km">0.50 km<\/strong>/); // bold km between date and type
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

  it('has no runner on the lanes', () => {
    expect(planPageHtml([], plans, { ...view, open: true }, now, true)).not.toContain('trail-runner');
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

describe('Todo list 2026-12-09', () => {
  const friday = new Date(run.startTime!).getTime(); // Friday 20 November 2026
  const plans = [plan('2026-11-20', { type: 'Easy' }), plan('2026-11-22', { id: 'sun', type: 'Long', distance: 12 })];

  it('Today: tapping a day shows that day in the big card, with a way back to today', () => {
    const now = todayPageHtml([run], plans, view, friday);
    expect(now).toContain('data-action="pick-day"');
    expect(now).toContain('Done today');
    expect(now).not.toContain('data-action="cal-today"');
    const sunday = todayPageHtml([run], plans, view, friday, false, false, '2026-11-22');
    expect(sunday).toContain('Planned · Sun 22 Nov');
    expect(sunday).toContain('data-action="cal-today"'); // the Today button
    expect(sunday).toContain('is-picked');
    const saturday = todayPageHtml([run], plans, view, friday, false, false, '2026-11-21');
    expect(saturday).toContain('Rest day');
    expect(saturday).toContain('data-action="new-plan-on" data-date="2026-11-21"');
    const past = todayPageHtml([run], plans, view, friday, false, false, '2026-11-17');
    expect(past).not.toContain('new-plan-on" data-date="2026-11-17"'); // no planning in the past
  });

  it('shows the week km on its own line: km run of km planned', () => {
    const html = calendarHtml({ id: 'today', look: 'detailed', view, runs: [run], plans, now: friday });
    expect(html).toContain('<div class="muted small cal-week-km">0.50 of 18 km</div>');
    const next = calendarHtml({ id: 'plan', look: 'detailed', view: { ...view, week: 1 }, runs: [run], plans: [plan('2026-11-25')], now: friday });
    expect(next).toContain('6 km planned');
  });

  it('Plan trail: tickets can be dragged, and every day can be tapped (or dropped on)', () => {
    const html = planPageHtml([], plans, { ...view, open: true }, friday, true);
    expect(html).toContain('data-drag-plan="sun"');
    expect(html).toContain('class="trail-day"');
    expect(html).toContain('data-action="new-plan-on" data-date="2026-11-21"');
  });

  it('plan form asks type, then distance, then when', () => {
    const html = planFormHtml({ date: '2026-11-23', distance: '', by: 'km', minutes: '', name: '', type: '' });
    const at = (t: string) => html.indexOf(t);
    expect(at('id="plan-type-label"')).toBeLessThan(at('for="plan-km"'));
    expect(at('for="plan-km"')).toBeLessThan(at('for="plan-date"'));
  });
});

describe('Plans by time, and with a name (2026-12-09)', () => {
  const friday = new Date(run.startTime!).getTime(); // Friday 20 November 2026
  const timed = plan('2026-11-22', { id: 't', distance: 0, minutes: 45, name: 'Park loop', type: 'Easy' });
  const plans = [plan('2026-11-21', { distance: 13 }), timed];

  it('adds km and minutes as "13 km + 45 min"', () => {
    expect(formatPlanTotal(13, 45)).toBe('13 km + 45 min');
    expect(formatPlanTotal(13, 0)).toBe('13 km');
    expect(formatPlanTotal(0, 45)).toBe('45 min');
  });

  it('shows "45 min" on the ticket, the name as title and the date in the second line', () => {
    const html = comingUpHtml([], plans, friday);
    expect(html).toContain('<span class="stub-km">45</span><span class="stub-unit">min</span>');
    expect(html).toContain('<span class="ticket-date">Park loop</span><span class="muted small">Sun 22 Nov</span>'); // no "In 2 days" when there's a name
    expect(html).toContain('13 km + 45 min'); // Coming up total
    const trail = planPageHtml([], plans, { ...view, open: true }, friday, true);
    expect(trail).toContain('13 km + 45 min'); // week header
    expect(trail).toContain('flex: 6; background: var(--easy)'); // 45 min ≈ 6 km, only for the bar
  });

  it('shows the time and the name on Today and "of 13 km + 45 min" under the week', () => {
    const html = todayPageHtml([], plans, view, friday, false, false, '2026-11-22');
    expect(html).toContain('<span class="hero-number">45</span><span class="hero-unit">min');
    // the name is the title, the amount comes after it in a smaller line (2026-12-10)
    expect(html).toContain('<span class="hero-name">Park loop</span>');
    expect(html.indexOf('hero-name')).toBeLessThan(html.indexOf('hero-number'));
    expect(html).toContain('hero-km is-sub');
    expect(html).toContain('0.00 of 13 km + 45 min');
  });

  it('plan form: "Distance | Time" switch and a name field', () => {
    const byKm = planFormHtml({ date: '2026-11-22', distance: '8', by: 'km', minutes: '', name: '', type: '' });
    expect(byKm).toContain('name="distance"');
    expect(byKm).toContain('data-action="plan-by" data-by="time"');
    expect(byKm).toMatch(/<h1>Plan an activity<\/h1>\s*<!--[^>]*-->\s*<input class="name-field" id="plan-name" form="plan-form"/); // name right under the title
    const byTime = planFormHtml(draftFor(timed));
    expect(byTime).toContain('name="minutes"');
    expect(byTime).not.toContain('name="distance"');
    expect(byTime).toContain('value="Park loop"');
    expect(planPreviewHtml(draftFor(timed), friday)).toContain('<span class="stub-unit">min</span>');
  });
});

describe('Twinkle colours on today\'s card (2026-12-09)', () => {
  it('are tone on tone: two shades of the card colour plus white', () => {
    expect(confettiColors('Easy')).toEqual(['#5c6e00', '#eef6c8', '#ffffff', '#5c6e00']);
    expect(confettiColors('Tempo')).toEqual(['#a46ca0', '#e7cfe5', '#ffffff', '#a46ca0']);
    expect(confettiColors()).toContain('var(--long)'); // no type: the mixed run colours
  });

  it('are used on the done ticket', () => {
    const html = todayPageHtml([run], [plan('2026-11-20', { type: 'Long' })], view, noon(2026, 10, 20), false, true);
    expect(html).toContain('fill: #c2475f');
    expect(html).toContain('fill: #ffe1e7');
    expect(html).not.toContain('fill: var(--tempo)');
  });
});

describe('Rest day on Today (2026-12-10)', () => {
  it('says "Rest day" once, with a line on why rest matters', () => {
    const html = todayPageHtml([], [], view, noon(2026, 10, 20));
    expect(html).toContain('<div class="hero-title">Rest day</div>');
    expect(html).not.toContain('<div class="hero-label">Today</div>'); // the page title already says Today
    expect(html).toContain('class="rest-note"');
    const other = todayPageHtml([], [], view, noon(2026, 10, 20), false, false, '2026-11-24');
    expect(other).toContain('<div class="hero-label">Tue 24 Nov</div>'); // another day keeps its date
  });
});

describe('A run without a plan on Today (2026-12-09)', () => {
  it('looks like a finished plan: a ticket in the run colour with the km run', () => {
    const typed = { ...run, type: 'Tempo' as const };
    const html = todayPageHtml([typed], [], view, noon(2026, 10, 20), false, true);
    expect(html).toContain('hero hero-ticket has-art" style="background: var(--tempo); color: #ffffff"');
    expect(html).toContain('Done today');
    expect(html).toContain('<span class="hero-number">0.5</span>');
    expect(html).toContain('data-action="open-run" data-id="run-1"');
    expect(html).toContain('class="hero-tear"');
    expect(html).toContain('fill: #a46ca0'); // tone-on-tone twinkles
    expect(html).not.toContain('hero-rest');
    expect(html).not.toContain('You ran');
  });
});
