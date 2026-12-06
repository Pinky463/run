// The Today page: today's planned run (large), the calendar, the coming 7 days, and the last run.

import type { Run } from '../model/run';
import type { PlannedRun } from '../model/plan';
import { dayKey } from '../analysis/weeks';
import { planForDay, runsOnDay } from '../analysis/plans';
import { calendarHtml, type CalendarView } from './calendar';
import { comingUpHtml } from './planPage';
import { esc, formatPlanKm, km, pace, shortDate } from './format';
import { typeColor, typeInk, typeOnColor } from './colors';
import { routeThumb } from './routeThumb';
import { icons } from './icons';

export function todayPageHtml(
  runs: Run[],
  plans: PlannedRun[],
  view: CalendarView,
  now = Date.now(),
  backupReminder = false,
): string {
  const today = dayKey(now);
  const dateText = new Date(now).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  return `
    <header class="page-head"><div><div class="muted small strong">${dateText}</div><h1>Today</h1></div><button class="icon-btn gear-btn" data-action="open-settings" aria-label="Settings">${icons.gear}</button></header>
    ${heroHtml(planForDay(plans, today), runsOnDay(runs, today)[0])}
    ${calendarHtml({ id: 'today', look: 'detailed', view, runs, plans, now })}
    <section class="coming-up">${comingUpHtml(runs, plans, now)}</section>
    ${runs[0] ? lastRunHtml(runs[0]) : ''}
    ${backupReminder ? `<button class="card reminder" data-action="open-settings"><span><strong>Time for a backup</strong><span class="muted small">Your runs only live in this browser.</span></span><span aria-hidden="true">›</span></button>` : ''}`;
}

/** The big card at the top. */
function heroHtml(plan: PlannedRun | undefined, run: Run | undefined): string {
  const done = run
    ? `<button class="hero-done" data-action="open-run" data-id="${run.id}">${icons.check}<span><strong>Done</strong> · ${km(run.stats.distance)} km${run.stats.pace ? ` at ${pace(run.stats.pace)}/km` : ''}</span><span aria-hidden="true">›</span></button>`
    : '';

  if (!plan) {
    return `
      <section class="hero hero-rest">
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

  const style = plan.type ? `background: ${typeColor(plan.type)}; color: ${typeOnColor(plan.type)}` : 'background: var(--tint); color: var(--text)';
  return `
    <section class="hero hero-ticket" style="${style}">
      <button class="hero-edit" data-action="edit-plan" data-id="${plan.id}">
        <span class="hero-label">Planned today</span>
        <span class="hero-km"><span class="hero-number">${formatPlanKm(plan.distance)}</span><span class="hero-unit">km<br><span class="hero-type">${plan.type ? `${plan.type} run` : 'run'}</span></span></span>
      </button>
      <div class="hero-tear" aria-hidden="true"><span></span></div>
      ${bottom}
    </section>`;
}

function lastRunHtml(run: Run): string {
  const when = shortDate(run.startTime ?? run.importedAt);
  const paceText = run.stats.pace ? ` · ${pace(run.stats.pace)}/km` : '';
  return `
    <button class="card last-run" data-action="open-run" data-id="${run.id}">
      <span class="thumb" style="--c: ${typeColor(run.type)}"><svg viewBox="0 0 40 40" width="32" height="32" aria-hidden="true"><path d="${routeThumb(run.segments)}" stroke="${typeInk(run.type)}"/></svg></span>
      <span class="run-text"><span class="muted small">Last run · ${when}</span><span><strong>${km(run.stats.distance)} km</strong>${paceText}${run.name ? ` · ${esc(run.name)}` : ''}</span></span>
      <span class="muted" aria-hidden="true">›</span>
    </button>`;
}
