// The Plan page (calendar + upcoming planned runs) and the form to add or edit one.

import type { Run, RunType } from '../model/run';
import type { PlannedRun } from '../model/plan';
import { dayKey } from '../analysis/weeks';
import { runsOnDay } from '../analysis/plans';
import { calendarHtml, type CalendarView } from './calendar';
import { esc, formatPlanKm } from './format';
import { RUN_TYPES, typeColor, typeInk, typeOnColor } from './colors';
import { icons, typeIcon } from './icons';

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
  const rows = upcoming.map((p) => planRowHtml(p, today, runsOnDay(runs, p.date).length > 0)).join('');
  return `
    <header class="page-head"><h1>Plan</h1><button class="btn btn-primary btn-small" data-action="new-plan">+ Plan run</button></header>
    ${calendarHtml({ id: 'plan', look: 'detailed', view, runs, plans, now })}
    <div class="row-between list-head"><strong>Upcoming</strong><span class="muted small">${upcoming.length ? `${upcoming.length} planned` : ''}</span></div>
    ${upcoming.length ? `<ul class="plan-list">${rows}</ul>` : `<p class="card empty muted">Nothing planned yet. Tap “+ Plan run” to add one.</p>`}`;
}

function planRowHtml(p: PlannedRun, today: string, done: boolean): string {
  const d = new Date(p.date + 'T12:00');
  const tomorrow = dayKey(new Date(d.getTime() - 24 * 3600 * 1000)) === today;
  let status = p.date === today ? 'Today' : tomorrow ? 'Tomorrow' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
  if (done) status += ' · done';
  else if (p.skipped) status += ' · skipped';
  const chip = p.type
    ? `<span class="chip" style="background: ${typeColor(p.type)}; color: ${typeOnColor(p.type)}">${typeIcon(p.type, 14)}${p.type}</span>`
    : '';
  return `
    <li><button class="card plan-row${done || p.skipped ? ' is-past' : ''}" data-action="edit-plan" data-id="${p.id}">
      <span class="date-tile" style="--c: ${typeColor(p.type)}; --ink: ${typeInk(p.type)}">
        <span class="date-dow">${d.toLocaleDateString('en-GB', { weekday: 'short' })}</span><span class="date-num">${d.getDate()}</span>
      </span>
      <span class="run-text"><span class="plan-km">${formatPlanKm(p.distance)} km</span><span class="muted small">${status}</span></span>
      ${chip}
    </button></li>`;
}

export function planFormHtml(draft: PlanDraft, error = ''): string {
  const typeOptions = (['', ...RUN_TYPES] as (RunType | '')[])
    .map((t) => {
      const style = t ? `--c: ${typeColor(t)}; --on: ${typeOnColor(t)}` : '--c: var(--tint); --on: var(--text)';
      return `
        <label class="type-option" style="${style}">
          <input type="radio" name="type" value="${t}"${draft.type === t ? ' checked' : ''}>
          <span>${t ? typeIcon(t, 16) : ''}${t || 'No type'}</span>
        </label>`;
    })
    .join('');
  return `
    <button class="back" data-action="close-plan">${icons.left}Plan</button>
    <h1>${draft.id ? 'Edit planned run' : 'Plan a run'}</h1>
    <form class="card form" data-form="plan" novalidate>
      <label>Date<input type="date" name="date" value="${esc(draft.date)}" required></label>
      <label>Distance (km)<input type="number" name="distance" inputmode="decimal" step="0.1" min="0.1" value="${esc(draft.distance)}" required></label>
      <fieldset class="type-options"><legend>Type (optional)</legend>${typeOptions}</fieldset>
      ${error ? `<p class="form-error" role="alert">${esc(error)}</p>` : ''}
      <button class="btn btn-primary" type="submit">Save</button>
      ${draft.id ? `<button class="btn btn-danger" type="button" data-action="delete-plan">Delete planned run</button>` : ''}
    </form>`;
}
