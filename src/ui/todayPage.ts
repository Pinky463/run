// The Today page: today's planned run (large), the calendar, the coming 7 days, and the last run.

import type { Run } from '../model/run';
import type { PlannedRun } from '../model/plan';
import { dayKey } from '../analysis/weeks';
import { planForDay, runsOnDay } from '../analysis/plans';
import { calendarHtml, type CalendarView } from './calendar';
import { comingUpHtml } from './planPage';
import { postcardHtml } from './runsPage';
import { esc, km, planAmount, shortDate } from './format';
import { typeColor, typeOnColor, confettiColors } from './colors';
import { icons } from './icons';
import { confetti } from './art';

export function todayPageHtml(
  runs: Run[],
  plans: PlannedRun[],
  view: CalendarView,
  now = Date.now(),
  backupReminder = false,
  drawings = false, // Settings → "New drawings (preview)"
  picked?: string, // the day tapped in the calendar ("YYYY-MM-DD"); the big card shows that day
): string {
  const today = dayKey(now);
  const day = picked ?? today;
  const dateText = new Date(now).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  return `
    <header class="page-head"><div><div class="muted small strong">${dateText}</div><h1>Today</h1></div><button class="icon-btn gear-btn" data-action="open-settings" aria-label="Settings">${icons.gear}</button></header>
    ${heroHtml(planForDay(plans, day), runsOnDay(runs, day)[0], drawings, day, today)}
    ${calendarHtml({ id: 'today', look: 'detailed', view, runs, plans, now, picked: day })}
    <section class="coming-up">${comingUpHtml(runs, plans, now)}</section>
    ${runs.length ? recentHtml(runs.slice(0, 2)) : ''}
    ${backupReminder ? `<button class="card reminder" data-action="open-settings"><span><strong>Time for a backup</strong><span class="muted small">Your runs only live in this browser.</span></span><span aria-hidden="true">›</span></button>` : ''}`;
}


/**
 * The big card at the top, for `day` (today, or another day tapped in the calendar).
 * With `drawings` on, twinkles in its corner once the run is done (see art.ts).
 */
function heroHtml(plan: PlannedRun | undefined, run: Run | undefined, drawings: boolean, day: string, today: string): string {
  const isToday = day === today;
  const dayName = shortDate(new Date(day + 'T12:00').getTime()); // "Tue 10 Dec"
  const done = run
    ? `<button class="hero-done" data-action="open-run" data-id="${run.id}">${icons.check}<span><strong>Done</strong> · ${km(run.stats.distance)} km</span><span aria-hidden="true">›</span></button>`
    : '';

  if (!plan) {
    // No plan: rest day, or a run without a plan (twinkles in the corner).
    // (the grey card has no run colour: mixed colours without white)
    const art = drawings && run ? confetti(confettiColors().slice(1)) : '';
    return `
      <section class="hero hero-rest${art ? ' has-art' : ''}">${art}
        <div class="hero-label">${isToday ? 'Today' : dayName}</div>
        <div class="hero-title">${run ? (isToday ? 'You ran today' : 'You ran') : 'Rest day'}</div>
        ${run ? done : `<div class="hero-actions">${day >= today ? `<button class="link" data-action="new-plan-on" data-date="${day}">Plan a run ›</button>` : ''}<button class="link" data-action="import">Import a run ›</button></div>`}
      </section>`;
  }

  let bottom: string;
  if (run) bottom = done;
  else if (plan.skipped)
    bottom = `<div class="hero-row"><span>Skipped${isToday ? ' today' : ''}</span><button class="btn btn-outline" data-action="unskip" data-id="${plan.id}">Undo</button></div>`;
  else
    bottom = `<div class="hero-buttons">
        <button class="btn btn-light" data-action="import">${icons.import}Import run</button>
        <button class="btn btn-outline" data-action="skip" data-id="${plan.id}">Skip</button>
      </div>`;

  // Once the run is done: twinkles in the top-right corner of the ticket.
  // Tone on tone: shades of the card's own colour plus white (see confettiColors).
  const party = drawings && run ? confetti(confettiColors(plan.type)) : '';

  const amount = planAmount(plan); // "8" km, or "45" min
  const style = plan.type ? `background: ${typeColor(plan.type)}; color: ${typeOnColor(plan.type)}` : 'background: var(--tint); color: var(--text)';
  return `
    <section class="hero hero-ticket${party ? ' has-art' : ''}" style="${style}">${party}
      <button class="hero-edit" data-action="edit-plan" data-id="${plan.id}">
        <span class="hero-label">${run ? 'Done' : 'Planned'}${isToday ? ' today' : ` · ${dayName}`}</span>
        <span class="hero-km"><span class="hero-number">${amount.num}</span><span class="hero-unit">${amount.unit}<br><span class="hero-type">${plan.type ? `${plan.type} run` : 'run'}</span></span></span>
        ${plan.name ? `<span class="hero-name">${esc(plan.name)}</span>` : ''}
      </button>
      <div class="hero-tear" aria-hidden="true"><span></span></div>
      ${bottom}
    </section>`;
}

/** The latest runs as postcards (planned runs are tickets, finished runs postcards). */
function recentHtml(recent: Run[]): string {
  return `
    <section class="coming-up">
      <div class="row-between list-head"><strong>Recent runs</strong><button class="link small" data-tab="runs">All runs ›</button></div>
      <ul class="postcards">${recent.map((r) => `<li>${postcardHtml(r)}</li>`).join('')}</ul>
    </section>`;
}
