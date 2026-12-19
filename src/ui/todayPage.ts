// The Today page: today's planned run (large), the calendar, the coming 7 days, and the last run.

import { workoutBarsHtml } from './workoutBars';
import { workoutItems } from '../analysis/workout';
import { isSwim, type Run, type RunType } from '../model/run';
import type { PlannedRun } from '../model/plan';
import { dayKey } from '../analysis/weeks';
import { planForDay, runsOnDay } from '../analysis/plans';
import { calendarHtml, type CalendarView } from './calendar';
import { comingUpHtml } from './planPage';
import { postcardHtml } from './runsPage';
import { esc, formatPlanKm, km, planAmount, shortDate, swimAmount } from './format';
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
  // Wrapped in .today-page for more space between the parts (2026-12-10: "feels a bit chaotic").
  return `<div class="today-page">
    <header class="page-head"><div><div class="muted small strong">${dateText}</div><h1>Today</h1></div><button class="icon-btn gear-btn" data-action="open-settings" aria-label="Settings">${icons.gear}</button></header>
    ${heroesHtml(runs, plans, drawings, day, today)}
    ${calendarHtml({ id: 'today', look: 'detailed', view, runs, plans, now, picked: day })}
    <section class="coming-up">${comingUpHtml(runs, plans, now)}</section>
    ${runs.length ? recentHtml(runs.slice(0, 2)) : ''}
    ${backupReminder ? `<button class="card reminder" data-action="open-settings"><span><strong>Time for a backup</strong><span class="muted small">Your activities only live in this browser.</span></span><span aria-hidden="true">›</span></button>` : ''}
    </div>`;
}


/**
 * The big card(s) at the top for `day`: one for running (planned and/or done) and one for
 * swimming (planned and/or logged); usually there is only one of them. Nothing at all: a rest day.
 */
function heroesHtml(runs: Run[], plans: PlannedRun[], drawings: boolean, day: string, today: string): string {
  const onDay = runsOnDay(runs, day);
  const run = onDay.find((r) => !isSwim(r));
  const swim = onDay.find(isSwim);
  const runPlan = planForDay(plans, day);
  const swimPlan = planForDay(plans, day, true);
  const cards = [
    runPlan || run ? heroHtml(runPlan, run, drawings, day, today) : '',
    swimPlan || swim ? heroHtml(swimPlan, swim, drawings, day, today) : '',
  ].filter(Boolean);
  return cards.length ? cards.join('') : heroHtml(undefined, undefined, drawings, day, today);
}

/**
 * One big card at the top, for `day` (today, or another day tapped in the calendar).
 * With `drawings` on, twinkles in its corner once the run is done (see art.ts).
 */
function heroHtml(plan: PlannedRun | undefined, run: Run | undefined, drawings: boolean, day: string, today: string): string {
  const isToday = day === today;
  const dayName = shortDate(new Date(day + 'T12:00').getTime()); // "Tue 10 Dec"
  // What was done: "8.20 km" for a run, "60 min" (or "1500 m") for a swim.
  const doneAmount = (r: Run) => {
    if (!isSwim(r)) return `${km(r.stats.distance)} km`;
    const a = swimAmount(r);
    return `${a.num} ${a.unit}`;
  };
  const done = run
    ? `<button class="hero-done" data-action="open-run" data-id="${run.id}">${icons.check}<span><strong>Done</strong> · ${doneAmount(run)}</span><span aria-hidden="true">›</span></button>`
    : '';

  if (!plan && run) {
    // A run without a plan: the same ticket as a finished plan, in the run's own colour,
    // with the km you ran. Tapping the top opens the run.
    const party = drawings ? confetti(confettiColors(run.type)) : '';
    return `
    <section class="hero hero-ticket${party ? ' has-art' : ''}" style="${ticketColors(run.type)}">${party}
      <button class="hero-edit" data-action="open-run" data-id="${run.id}">
        <span class="hero-label">Done${isToday ? ' today' : ` · ${dayName}`}</span>
        ${isSwim(run) ? heroAmount(swimAmount(run).num, swimAmount(run).unit, run.type, run.name) : heroAmount(formatPlanKm(run.stats.distance / 1000), 'km', run.type, run.name)}
      </button>
      <div class="hero-tear" aria-hidden="true"><span></span></div>
      ${done}
    </section>`;
  }

  if (!plan) {
    // No plan and no run: a rest day.
    return `
      <section class="hero hero-rest">
        ${isToday ? '' : `<div class="hero-label">${dayName}</div>`}
        <div class="hero-title">Rest day</div>
        <p class="rest-note">Nothing planned.</p>
        <div class="hero-actions">${day >= today ? `<button class="link" data-action="new-plan-on" data-date="${day}">Plan an activity ›</button>` : ''}<button class="link" data-action="import">Import a run ›</button><button class="link" data-action="log-swim" data-date="${day}">Log a swim ›</button></div>
      </section>`;
  }

  let bottom: string;
  if (run) bottom = done;
  else if (plan.skipped)
    bottom = `<div class="hero-row"><span>Skipped${isToday ? ' today' : ''}</span><button class="btn btn-outline" data-action="unskip" data-id="${plan.id}">Undo</button></div>`;
  else
    bottom = `<div class="hero-buttons">
        ${isSwim(plan)
          ? `<button class="btn btn-light" data-action="log-swim" data-date="${day}">Log swim</button>`
          : `<button class="btn btn-light" data-action="import">${icons.import}Import run</button>`}
        <button class="btn btn-outline" data-action="skip" data-id="${plan.id}">Skip</button>
      </div>`;

  // Once the run is done: twinkles in the top-right corner of the ticket.
  // Tone on tone: shades of the card's own colour plus white (see confettiColors).
  const party = drawings && run ? confetti(confettiColors(plan.type)) : '';

  const amount = planAmount(plan); // "8" km, or "45" min
  return `
    <section class="hero hero-ticket${party ? ' has-art' : ''}" style="${ticketColors(plan.type)}">${party}
      <button class="hero-edit" data-action="edit-plan" data-id="${plan.id}">
        <span class="hero-label">${run ? 'Done' : 'Planned'}${isToday ? ' today' : ` · ${dayName}`}</span>
        ${heroAmount(amount.num, amount.unit, plan.type, plan.name)}
        ${plan.workout ? workoutBarsHtml(workoutItems(plan.workout), 'currentColor') /* the workout's small bars */ : ''}
      </button>
      <div class="hero-tear" aria-hidden="true"><span></span></div>
      ${bottom}
    </section>`;
}

/**
 * The big number on the ticket ("8 km / Easy run"). With a name, the name is the
 * title and the amount moves under it in a smaller line ("8 km · Easy run").
 */
function heroAmount(num: string, unit: string, type: RunType | undefined, name: string | undefined): string {
  const typeText = type === 'Swim' ? 'Swim' : type ? `${type} run` : 'run';
  if (name)
    return `<span class="hero-name">${esc(name)}</span>
        <span class="hero-km is-sub"><span class="hero-number">${num}</span><span class="hero-unit">${unit ? `${unit} ` : ''}<span class="hero-type">· ${typeText}</span></span></span>`;
  return `<span class="hero-km"><span class="hero-number">${num}</span><span class="hero-unit">${unit ? `${unit}<br>` : ''}<span class="hero-type">${typeText}</span></span></span>`;
}

/** The big ticket's colours: the run type's colour, or a soft grey without a type. */
const ticketColors = (t?: RunType) =>
  t ? `background: ${typeColor(t)}; color: ${typeOnColor(t)}` : 'background: var(--tint); color: var(--text)';

/** The latest runs (and swims) as postcards (planned runs are tickets, finished runs postcards). */
function recentHtml(recent: Run[]): string {
  const title = recent.some(isSwim) ? 'Recent' : 'Recent runs';
  return `
    <section class="coming-up">
      <div class="row-between list-head"><strong>${title}</strong><button class="link small" data-tab="runs">See all ›</button></div>
      <ul class="postcards">${recent.map((r) => `<li>${postcardHtml(r)}</li>`).join('')}</ul>
    </section>`;
}
