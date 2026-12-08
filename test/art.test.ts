// The drawing kit (src/ui/art.ts) and where it shows up: Today's card, behind the Settings switch.

import { describe, expect, it } from 'vitest';
import type { PlannedRun } from '../src/model/plan';
import { buildRun } from '../src/import/importRuns';
import { confetti, flagFriend, runner } from '../src/ui/art';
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

describe('Settings switch', () => {
  it('is off unless turned on', () => {
    expect(settingsPageHtml({ zone: 400, runCount: 0, planCount: 0 })).toContain('id="drawings" class="switch">');
    expect(settingsPageHtml({ zone: 400, runCount: 0, planCount: 0, drawings: true })).toContain('id="drawings" class="switch" checked');
  });
});
