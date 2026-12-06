// The Plan page (calendar + upcoming planned runs) and the form to add or edit one.

import type { Run, RunType } from '../model/run';
import type { PlannedRun } from '../model/plan';
import { dayKey, startOfWeek } from '../analysis/weeks';
import { plansByWeek, runsOnDay } from '../analysis/plans';
import { calendarHtml, type CalendarView } from './calendar';
import { esc, formatPlanKm, weekLabel } from './format';
import { RUN_TYPES, typeColor, typeInk, typeOnColor } from './colors';
import { icons } from './icons';

/** The form's contents while adding or editing a plan. */
export interface PlanDraft {
  id?: string; // missing for a new plan
  date: string; // "2026-12-06"
  distance: string; // as typed, e.g. "6.5"
  type: RunType | '';
}

export function planPageHtml(runs: Run[], plans: PlannedRun[], view: CalendarView, now = Date.now()): string {
  const today = dayKey(now);
  const upcoming = plans.filter((p) => p.date >= today);
  const thisMonday = startOfWeek(now).getTime();
  const weeks = plansByWeek(upcoming)
    .map((w) => {
      const rows = w.plans.map((p) => planRowHtml(p, today, runsOnDay(runs, p.date).length > 0)).join('');
      return `
        <div class="row-between list-head"><strong>${weekLabel(w.start, thisMonday)}</strong><span class="muted small">${formatPlanKm(w.km)} km</span></div>
        <ul class="plan-list">${rows}</ul>`;
    })
    .join('');
  return `
    <header class="page-head"><h1>Plan</h1><button class="btn btn-primary btn-small" data-action="new-plan">+ Plan run</button></header>
    ${calendarHtml({ id: 'plan', look: 'detailed', view, runs, plans, now })}
    ${upcoming.length ? weeks : `<p class="card empty muted">Nothing planned yet. Tap a day in the calendar or “+ Plan run” to add one.</p>`}`;
}

function planRowHtml(p: PlannedRun, today: string, done: boolean): string {
  let status = dayStatus(p.date, today, false);
  if (done) status += ' · done';
  else if (p.skipped) status += ' · skipped';
  return `
    <li><button class="card plan-row plan-ticket${done || p.skipped ? ' is-past' : ''}" data-action="edit-plan" data-id="${p.id}"
        style="${ticketVars(p.type)}">${ticketInner(p.date, `${formatPlanKm(p.distance)} km`, status, p.type)}</button></li>`;
}

/** "Today", "Tomorrow", or the date ("8 December", or with `long` "Tuesday 8 December"). */
function dayStatus(date: string, today: string, long: boolean): string {
  if (date === today) return 'Today';
  const d = new Date(date + 'T12:00');
  if (dayKey(new Date(d.getTime() - 24 * 3600 * 1000)) === today) return 'Tomorrow';
  return d.toLocaleDateString('en-GB', long ? { weekday: 'long', day: 'numeric', month: 'long' } : { day: 'numeric', month: 'long' });
}

const ticketVars = (type?: RunType) => `--c: ${typeColor(type)}; --on: ${typeOnColor(type)}; --ink: ${typeInk(type)}`;

/**
 * The inside of a ticket: the date on a stub in the type colour, a dashed
 * tear line with a notch at the top and bottom, then km, status and type.
 */
function ticketInner(date: string | undefined, kmText: string, status: string, type?: RunType): string {
  const d = date ? new Date(date + 'T12:00') : undefined;
  const stub = d
    ? `<span class="date-dow">${d.toLocaleDateString('en-GB', { weekday: 'short' })}</span><span class="date-num">${d.getDate()}</span>`
    : '<span class="date-num">–</span>';
  return `
      <span class="ticket-stub">${stub}</span>
      <span class="ticket-tear" aria-hidden="true"></span>
      <span class="run-text"><span class="plan-km">${kmText}</span><span class="muted small">${status}</span></span>
      ${type ? `<span class="ticket-type">${type}</span>` : ''}`;
}

/** The ticket at the top of the plan form; redrawn live while you fill in the form. */
export function planPreviewHtml(draft: PlanDraft, now = Date.now()): string {
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(draft.date);
  const distance = Number(draft.distance.replace(',', '.'));
  const kmText = distance > 0 ? `${formatPlanKm(distance)} km` : '– km';
  const status = valid ? dayStatus(draft.date, dayKey(now), true) : 'Pick a day';
  return `<div class="card plan-ticket ticket-preview" style="${ticketVars(draft.type || undefined)}">${ticketInner(valid ? draft.date : undefined, kmText, status, draft.type || undefined)}</div>`;
}

const QUICK_KM = [5, 8, 10, 15, 21.1];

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
          aria-pressed="${draft.date === k}" aria-label="${d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}${other ? ', already has a planned run' : ''}">
        <span class="day-chip-dow">${label}</span><span class="day-chip-num">${d.getDate()}</span>
        <span class="day-chip-dot" style="background: ${other ? typeColor(other.type) : 'transparent'}"></span></button>`;
    })
    .join('');

  const kmChips = QUICK_KM.map((k) => `<button type="button" class="km-chip" data-action="pick-km" data-km="${k}">${k}</button>`).join('');

  const typeOptions = (['', ...RUN_TYPES] as (RunType | '')[])
    .map((t) => {
      const style = t ? `--c: ${typeColor(t)}; --on: ${typeOnColor(t)}` : '--c: var(--tint); --on: var(--text)';
      return `
        <label class="type-option" style="${style}">
          <input type="radio" name="type" value="${t}"${draft.type === t ? ' checked' : ''}>
          <span>${t || 'No type'}</span>
        </label>`;
    })
    .join('');

  return `
    <button class="back" data-action="close-plan">${icons.left}Plan</button>
    <h1>${draft.id ? 'Edit planned run' : 'Plan a run'}</h1>
    <div id="plan-preview">${planPreviewHtml(draft, now)}</div>
    <form class="plan-form" data-form="plan" novalidate>
      <fieldset class="form-part">
        <legend>When</legend>
        <div class="day-chips">${dayChips}</div>
        <label class="other-date">Or pick a date<input type="date" name="date" value="${esc(draft.date)}" required></label>
      </fieldset>
      <fieldset class="form-part">
        <legend>Distance</legend>
        <div class="km-stepper">
          <button type="button" class="step-btn" data-action="km-step" data-step="-0.5" aria-label="Half a kilometre less">−</button>
          <label class="km-field"><input type="number" name="distance" inputmode="decimal" step="0.1" min="0.1" value="${esc(draft.distance)}" placeholder="0" aria-label="Distance in km" required><span aria-hidden="true">km</span></label>
          <button type="button" class="step-btn" data-action="km-step" data-step="0.5" aria-label="Half a kilometre more">+</button>
        </div>
        <div class="km-chips">${kmChips}</div>
      </fieldset>
      <fieldset class="form-part type-options"><legend>Type</legend>${typeOptions}</fieldset>
      ${error ? `<p class="form-error" role="alert">${esc(error)}</p>` : ''}
      <button class="btn btn-primary btn-save" type="submit">${draft.id ? 'Save changes' : 'Add to plan'}</button>
      ${draft.id ? `<button class="btn btn-danger" type="button" data-action="delete-plan">Delete planned run</button>` : ''}
    </form>`;
}
