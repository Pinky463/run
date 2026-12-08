// The Today page: today's planned run (large), the calendar, the coming 7 days, and the last run.

import type { Run } from '../model/run';
import type { PlannedRun } from '../model/plan';
import { dayKey } from '../analysis/weeks';
import { planForDay, runsOnDay } from '../analysis/plans';
import { calendarHtml, type CalendarView } from './calendar';
import { comingUpHtml } from './planPage';
import { postcardHtml } from './runsPage';
import { formatPlanKm, km } from './format';
import { typeColor, typeOnColor } from './colors';
import { icons } from './icons';
import { confetti, flagFriend, runner } from './art';

export function todayPageHtml(
  runs: Run[],
  plans: PlannedRun[],
  view: CalendarView,
  now = Date.now(),
  backupReminder = false,
  drawings = false, // Settings → "New drawings (preview)"
): string {
  const today = dayKey(now);
  const dateText = new Date(now).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  return `
    <header class="page-head"><div><div class="muted small strong">${dateText}</div><h1>Today</h1></div><button class="icon-btn gear-btn" data-action="open-settings" aria-label="Settings">${icons.gear}</button></header>
    ${heroHtml(planForDay(plans, today), runsOnDay(runs, today)[0], drawings)}
    ${calendarHtml({ id: 'today', look: 'detailed', view, runs, plans, now })}
    <section class="coming-up">${comingUpHtml(runs, plans, now)}</section>
    ${runs.length ? recentHtml(runs.slice(0, 2), drawings) : ''}
    ${backupReminder ? `<button class="card reminder" data-action="open-settings"><span><strong>Time for a backup</strong><span class="muted small">Your runs only live in this browser.</span></span><span aria-hidden="true">›</span></button>` : ''}`;
}

/** Confetti colours: white plus a few run colours, so some always stand out on the card. */
const PARTY = ['#ffffff', 'var(--tempo)', 'var(--intervals)', 'var(--event)', 'var(--long)'];

/** The big card at the top. With `drawings` on, a little runner lives in the card (see art.ts). */
function heroHtml(plan: PlannedRun | undefined, run: Run | undefined, drawings = false): string {
  const done = run
    ? `<button class="hero-done" data-action="open-run" data-id="${run.id}">${icons.check}<span><strong>Done</strong> · ${km(run.stats.distance)} km</span><span aria-hidden="true">›</span></button>`
    : '';

  if (!plan) {
    // No plan: rest day (runner lazing), or a run without a plan (runner cheering next to the flag).
    const art = !drawings
      ? ''
      : run
        ? confetti(PARTY.slice(1)) + runner('done', typeColor(run.type), typeOnColor(run.type), 'art art-corner art-runner-corner') + flagFriend('art art-corner art-flag-corner')
        : runner('rest', 'var(--untyped)', '#111111', 'art art-corner');
    return `
      <section class="hero hero-rest${drawings ? ' has-art' : ''}">${art}
        <div class="hero-label">Today</div>
        <div class="hero-title">${run ? 'You ran today' : 'Rest day'}</div>
        ${run ? done : `<div class="hero-actions"><button class="link" data-action="new-plan-today">Plan a run ›</button><button class="link" data-action="import">Import a run ›</button></div>`}
      </section>`;
  }

  let bottom: string;
  if (run) bottom = done;
  else if (plan.skipped)
    bottom = `<div class="hero-row"><span>Skipped today</span><button class="btn btn-outline" data-action="unskip" data-id="${plan.id}">Undo</button></div>`;
  else
    bottom = `<div class="hero-buttons">
        <button class="btn btn-light" data-action="import">${icons.import}Import run</button>
        <button class="btn btn-outline" data-action="skip" data-id="${plan.id}">Skip</button>
      </div>`;

  // On today's ticket the runner stands on the tear line. Its head is white, because the
  // ticket already has the run's colour.
  let art = '';
  let party = '';
  if (drawings) {
    if (run) {
      party = confetti(PARTY);
      art = runner('done', '#ffffff', '#111111', 'art art-runner art-runner-done') + flagFriend('art art-flag');
    } else art = runner(plan.skipped ? 'wave' : 'warm', '#ffffff', '#111111', 'art art-runner');
  }

  const style = plan.type ? `background: ${typeColor(plan.type)}; color: ${typeOnColor(plan.type)}` : 'background: var(--tint); color: var(--text)';
  return `
    <section class="hero hero-ticket${drawings ? ' has-art' : ''}" style="${style}">${party}
      <button class="hero-edit" data-action="edit-plan" data-id="${plan.id}">
        <span class="hero-label">${run ? 'Done today' : 'Planned today'}</span>
        <span class="hero-km"><span class="hero-number">${formatPlanKm(plan.distance)}</span><span class="hero-unit">km<br><span class="hero-type">${plan.type ? `${plan.type} run` : 'run'}</span></span></span>
      </button>
      <div class="hero-tear" aria-hidden="true"><span></span>${art}</div>
      ${bottom}
    </section>`;
}

/** The latest runs as postcards (planned runs are tickets, finished runs postcards). */
function recentHtml(recent: Run[], drawings: boolean): string {
  return `
    <section class="coming-up">
      <div class="row-between list-head"><strong>Recent runs</strong><button class="link small" data-tab="runs">All runs ›</button></div>
      <ul class="postcards">${recent.map((r) => `<li>${postcardHtml(r, drawings)}</li>`).join('')}</ul>
    </section>`;
}
