// The Plan page (calendar + upcoming planned runs) and the form to add or edit one.

import type { Run, RunType } from '../model/run';
import type { PlannedRun, PlanWorkout, WorkoutStep } from '../model/plan';
import { groupSteps, isRepeat, stepTime, workoutSeconds, type WorkoutItem } from '../analysis/workout';
import { dayKey, startOfWeek } from '../analysis/weeks';
import { isPlanDone, plansByWeek } from '../analysis/plans';
import { isSwim } from '../model/run';
import { calendarHtml, type CalendarView } from './calendar';
import { esc, formatPlanKm, formatPlanTotalWithSwims, planAmount, weekLabel } from './format';
import { PLAN_TYPES, ticketStyle, typeColor } from './colors';
import { icons } from './icons';
import { planTrailHtml } from './planTrail';

/** The form's contents while adding or editing a plan. */
export interface PlanDraft {
  id?: string; // missing for a new plan
  date: string; // "2026-12-06"
  distance: string; // as typed, e.g. "6.5"
  by: 'km' | 'time'; // plan a distance, or a time instead
  minutes: string; // as typed, e.g. "45" (when planned by time)
  name: string; // optional
  type: RunType | '';
  workout?: PlanWorkout; // imported from Zoned, shown at the top of the form
}

/** An empty form (optionally on a day already chosen by tapping it). */
export const emptyDraft = (date = ''): PlanDraft => ({ date, distance: '', by: 'km', minutes: '', name: '', type: '' });

/** The form filled in with an existing plan. */
export const draftFor = (p: PlannedRun): PlanDraft => ({
  id: p.id,
  date: p.date,
  distance: p.minutes ? '' : String(p.distance),
  by: p.minutes ? 'time' : 'km',
  minutes: p.minutes ? String(p.minutes) : '',
  name: p.name ?? '',
  type: p.type ?? '',
  workout: p.workout,
});

/** The Plan page title with its buttons: Import (a Zoned workout, see fitWorkout.ts) and + Plan. */
const planHeadHtml = () =>
  `<header class="page-head"><h1>Plan</h1><span class="head-buttons">` +
  `<button class="btn btn-light btn-small" data-action="import-zoned" aria-label="Import a workout from Zoned">${icons.import}Import</button>` +
  `<button class="btn btn-primary btn-small" data-action="new-plan">+ Plan</button></span></header>`;

export function planPageHtml(
  runs: Run[],
  plans: PlannedRun[],
  view: CalendarView,
  now = Date.now(),
  trail = false, // Settings → "Plan as a trail"
): string {
  const today = dayKey(now);
  const upcoming = plans.filter((p) => p.date >= today);
  if (trail && upcoming.length) {
    // The plans as a trail map (see planTrail.ts).
    const ticket = (p: PlannedRun) => trailTicketHtml(p, today, isPlanDone(runs, p));
    return `
    ${planHeadHtml()}
    ${calendarHtml({ id: 'plan', look: 'detailed', view, runs, plans, now })}
    ${planTrailHtml(runs, upcoming, now, ticket)}`;
  }
  const thisMonday = startOfWeek(now).getTime();
  const weeks = plansByWeek(upcoming)
    .map((w) => {
      const rows = w.plans.map((p) => planRowHtml(p, today, isPlanDone(runs, p))).join('');
      return `
        <div class="row-between list-head"><strong>${weekLabel(w.start, thisMonday)}</strong><span class="muted small">${formatPlanTotalWithSwims(w.km, w.minutes, w.swims)}</span></div>
        <ul class="plan-list">${rows}</ul>`;
    })
    .join('');
  return `
    ${planHeadHtml()}
    ${calendarHtml({ id: 'plan', look: 'detailed', view, runs, plans, now })}
    ${upcoming.length ? weeks : `<p class="card empty muted">Nothing planned yet. Tap a day in the calendar or “+ Plan” to add one.</p>`}`;
}

/**
 * Today page: the planned runs of the coming 7 days (tomorrow up to a week
 * from today; today's own plan is the big card), as the same tickets.
 */
export function comingUpHtml(runs: Run[], plans: PlannedRun[], now = Date.now()): string {
  const today = dayKey(now);
  const d = new Date(now);
  const last = dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7));
  const soon = plans.filter((p) => p.date > today && p.date <= last && !p.skipped);
  // Running km/minutes, with planned swims counted apart ("14 km · 2 swims").
  const runPlans = soon.filter((p) => !isSwim(p));
  const km = runPlans.reduce((s, p) => s + p.distance, 0);
  const minutes = runPlans.reduce((s, p) => s + (p.minutes ?? 0), 0);
  const total = formatPlanTotalWithSwims(km, minutes, soon.length - runPlans.length);
  const head = `<div class="row-between list-head"><strong>Coming up</strong><span class="muted small">${soon.length ? total : ''}</span></div>`;
  if (!soon.length) {
    return `${head}<p class="muted small coming-empty">Nothing planned for the next 7 days. <button class="link" data-action="new-plan">Plan an activity ›</button></p>`;
  }
  const rows = soon.map((p) => planRowHtml(p, today, isPlanDone(runs, p))).join('');
  return `${head}<ul class="plan-list">${rows}</ul>`;
}

function planRowHtml(p: PlannedRun, today: string, done: boolean): string {
  // With a name, the name is the title and the date moves to the second line (without "Tomorrow").
  let sub = p.name ? shortDay(p.date) : relativeDay(p.date, today);
  if (done) sub += ' · done';
  else if (p.skipped) sub += ' · skipped';
  return `
    <li><button class="card plan-row plan-ticket${done || p.skipped ? ' is-past' : ''}" data-action="edit-plan" data-id="${p.id}"
        style="${ticketVars(p.type)}">${ticketInner(planAmount(p), p.name ? esc(p.name) : dateText(p.date), sub, p.type)}</button></li>`;
}

/** A small ticket for the trail map: the type moves into the second line ("In 2 days · Tempo"). */
function trailTicketHtml(p: PlannedRun, today: string, done: boolean): string {
  const short = shortDay(p.date);
  let sub = p.name ? short : relativeDay(p.date, today);
  if (done) sub += ' · done';
  else if (p.skipped) sub += ' · skipped';
  else if (p.type) sub += ` · <span class="ticket-type-inline">${p.type}</span>`;
  // data-drag-plan: hold (or drag with a mouse) to move it to another day on the trail.
  return `<button class="card plan-ticket trail-plan${done || p.skipped ? ' is-past' : ''}" data-action="edit-plan" data-id="${p.id}" data-drag-plan="${p.id}"
      style="${ticketVars(p.type)}">${ticketInner(planAmount(p), p.name ? esc(p.name) : short, sub)}</button>`;
}

/** "Tue 8 Dec" */
const shortDay = (date: string) =>
  new Date(date + 'T12:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

/** "Tue 8 December" */
const dateText = (date: string) =>
  new Date(date + 'T12:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'long' });

/** "Today", "Tomorrow", "In 5 days" (or "Yesterday", "3 days ago"). */
function relativeDay(date: string, today: string): string {
  const days = Math.round((new Date(date + 'T12:00').getTime() - new Date(today + 'T12:00').getTime()) / (24 * 3600 * 1000));
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days === -1) return 'Yesterday';
  return days > 0 ? `In ${days} days` : `${-days} days ago`;
}

const ticketVars = ticketStyle;

/**
 * The inside of a ticket: the distance on a stub in the type colour, a dashed
 * tear line with a notch at the top and bottom, then the date, a short
 * "Today / In 5 days" line, and the type.
 */
function ticketInner(amount: { num: string; unit: string }, title: string, sub: string, type?: RunType): string {
  return `
      <span class="ticket-stub"><span class="stub-km">${amount.num}</span><span class="stub-unit">${amount.unit}</span></span>
      <span class="ticket-tear" aria-hidden="true"></span>
      <span class="run-text"><span class="ticket-date">${title}</span><span class="muted small">${sub}</span></span>
      ${type ? `<span class="ticket-type">${type}</span>` : ''}`;
}

/** The ticket at the top of the plan form; redrawn live while you fill in the form. */
export function planPreviewHtml(draft: PlanDraft, now = Date.now()): string {
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(draft.date);
  const value = Number((draft.by === 'time' ? draft.minutes : draft.distance).replace(',', '.'));
  const amount = { num: value > 0 ? (draft.by === 'time' ? String(Math.round(value)) : formatPlanKm(value)) : '–', unit: draft.by === 'time' ? 'min' : 'km' };
  const name = draft.name.trim();
  const title = name ? esc(name) : valid ? dateText(draft.date) : 'Pick a day';
  const sub = valid ? (name ? shortDay(draft.date) : relativeDay(draft.date, dayKey(now))) : '';
  return `<div class="card plan-ticket ticket-preview" style="${ticketVars(draft.type || undefined)}">${ticketInner(amount, title, sub, draft.type || undefined)}</div>`;
}

const QUICK_KM = [5, 8, 10, 15, 21.1];
const QUICK_MIN = [30, 45, 60, 90];

/** One workout step: time, name, zone ("15 min  Progressive jog  Z2"). */
function stepHtml(s: WorkoutStep, extra = ''): string {
  return `<li class="wk-step wk-${s.kind}"><span class="wk-time">${stepTime(s.seconds)}</span>` +
    `<span class="wk-name">${esc(s.name)}${extra}</span>${s.zone ? `<span class="wk-zone">Z${s.zone}</span>` : ''}</li>`;
}

/** Steps and repeats; a repeat is "12×" with its steps indented and the recovery "between" under them. */
function workoutItemsHtml(items: WorkoutItem[]): string {
  return items
    .map((it) => {
      if (!isRepeat(it)) return stepHtml(it);
      const between = it.between
        .map((b) => (isRepeat(b) ? workoutItemsHtml([b]) : stepHtml(b, ' <span class="wk-between">between</span>')))
        .join('');
      return `<li class="wk-repeat"><span class="wk-count">${it.count}×</span><ul>${workoutItemsHtml(it.steps)}${between}</ul></li>`;
    })
    .join('');
}

/** The workout from Zoned: its steps with times and zones, and a link to the full explanation. */
export function workoutHtml(w: PlanWorkout | undefined): string {
  if (!w?.steps?.length) return '';
  const link = w.link
    ? `<a class="wk-link" href="${esc(w.link)}" target="_blank" rel="noopener noreferrer">Read more on Zoned ›</a>`
    : '';
  return `
      <div class="form-section workout">
        <div class="form-row"><span class="form-label">Workout</span><span class="muted small">${stepTime(workoutSeconds(w.steps))}</span></div>
        <ul class="wk-list">${workoutItemsHtml(groupSteps(w.steps))}</ul>
        ${link}
      </div>`;
}

export function planFormHtml(draft: PlanDraft, error = '', now = Date.now(), plans: PlannedRun[] = []): string {
  // The next 14 days to tap; days with another plan get a dot in its colour.
  const today = new Date(now);
  const days = Array.from({ length: 14 }, (_, i) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + i));
  const dayChips = days
    .map((d, i) => {
      const k = dayKey(d);
      const other = plans.find((p) => p.date === k && p.id !== draft.id && !p.skipped);
      const label = i === 0 ? 'Today' : d.toLocaleDateString('en-GB', { weekday: 'short' });
      return `<button type="button" class="day-chip${draft.date === k ? ' is-selected' : ''}" data-action="pick-date" data-date="${k}"
          aria-pressed="${draft.date === k}" aria-label="${d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}${other ? ', already has a planned activity' : ''}">
        <span class="day-chip-dow">${label}</span><span class="day-chip-num">${d.getDate()}</span>
        <span class="day-chip-dot" style="background: ${other ? typeColor(other.type) : 'transparent'}"></span></button>`;
    })
    .join('');

  const byTime = draft.by === 'time';
  const kmChips = byTime
    ? QUICK_MIN.map((m) => `<button type="button" class="km-chip" data-action="pick-km" data-km="${m}">${m}</button>`).join('')
    : QUICK_KM.map((k) => `<button type="button" class="km-chip" data-action="pick-km" data-km="${k}">${k}</button>`).join('');
  // "Distance | Time": two words; the chosen one is dark (like the Runs chart switch).
  const byBtn = (by: PlanDraft['by'], text: string) =>
    `<button type="button" class="metric-switch${draft.by === by ? ' is-active' : ''}" data-action="plan-by" data-by="${by}" aria-pressed="${draft.by === by}">${text}</button>`;
  // The number field: km in steps of 0.5, or minutes in steps of 5.
  const field = byTime
    ? `<button type="button" class="step-btn" data-action="km-step" data-step="-5" aria-label="5 minutes less">−</button>
            <span class="km-field"><input id="plan-km" type="number" name="minutes" inputmode="numeric" step="1" min="1" value="${esc(draft.minutes)}" placeholder="0" required><span aria-hidden="true">min</span></span>
            <button type="button" class="step-btn" data-action="km-step" data-step="5" aria-label="5 minutes more">+</button>`
    : `<button type="button" class="step-btn" data-action="km-step" data-step="-0.5" aria-label="Half a kilometre less">−</button>
            <span class="km-field"><input id="plan-km" type="number" name="distance" inputmode="decimal" step="0.1" min="0.1" value="${esc(draft.distance)}" placeholder="0" required><span aria-hidden="true">km</span></span>
            <button type="button" class="step-btn" data-action="km-step" data-step="0.5" aria-label="Half a kilometre more">+</button>`;

  // Type: small colour squares; the ring marks the chosen one, its name shows on the right.
  // Swim (2026-12-11) is the last square; picking it on an empty form switches to 60 minutes.
  const typeSquares = (['', ...PLAN_TYPES] as (RunType | '')[])
    .map((t) => `
        <label class="type-choice">
          <span class="type-square${t ? '' : ' is-none'}" style="${t ? `--c: ${typeColor(t)}` : ''}">
            <input type="radio" name="type" value="${t}"${draft.type === t ? ' checked' : ''}>
          </span>
          <span class="type-name">${t || 'None'}</span>
        </label>`)
    .join('');

  return `
    <button class="back" data-action="close-plan">${icons.left}Plan</button>
    <h1>${draft.id ? 'Edit planned activity' : 'Plan an activity'}</h1>
    <!-- The optional name: typed straight under the title, without a box (it belongs to the form below via form="plan-form"). -->
    <input class="name-field" id="plan-name" form="plan-form" type="text" name="name" value="${esc(draft.name)}" placeholder="Add a name" aria-label="Name (optional)" maxlength="60" autocomplete="off">
    <div id="plan-preview">${planPreviewHtml(draft, now)}</div>
    <form class="plan-form" id="plan-form" data-form="plan" novalidate>
      <!-- A workout imported from Zoned comes first: reading it is why you open it. -->
      ${workoutHtml(draft.workout)}
      <!-- Order: type, distance, then when (the date is usually already picked by tapping a day). -->
      <div class="form-section">
        <div class="form-row">
          <span class="form-label" id="plan-type-label">Type</span>
        </div>
        <div class="type-squares" role="radiogroup" aria-labelledby="plan-type-label">${typeSquares}</div>
      </div>
      <div class="form-section">
        <div class="form-row">
          <span class="form-label plan-by"><label class="visually-hidden" for="plan-km">${byTime ? 'Time' : 'Distance'}</label>${byBtn('km', 'Distance')}${byBtn('time', 'Time')}</span>
          <div class="km-stepper">
            ${field}
          </div>
        </div>
        <div class="km-chips">${kmChips}</div>
      </div>
      <div class="form-section">
        <div class="form-row">
          <label class="form-label" for="plan-date">When</label>
          <input class="date-field" id="plan-date" type="date" name="date" value="${esc(draft.date)}" required>
        </div>
        <div class="day-chips">${dayChips}</div>
      </div>
      ${error ? `<p class="form-error" role="alert">${esc(error)}</p>` : ''}
      <button class="btn btn-primary btn-save" type="submit">${draft.id ? 'Save changes' : 'Add to plan'}</button>
      ${draft.id ? `<button class="btn btn-danger" type="button" data-action="delete-plan">Delete planned activity</button>` : ''}
    </form>`;
}
