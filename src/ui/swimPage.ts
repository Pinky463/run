// Swims (2026-12-11): pool swims are logged by hand (the watch records them without GPS,
// so there is no file to import). A logged swim is stored like a run with type 'Swim',
// no points and source 'manual', so the calendar, Today, the run list and the backup
// show it without extra work. This file has the form to log one and its detail page.

import type { Run } from '../model/run';
import type { PlannedRun } from '../model/plan';
import { runDate } from '../storage/db';
import { duration, esc, pace, planAmountText } from './format';
import { typeColor, typeOnColor } from './colors';
import { icons } from './icons';

/** The swim form's contents while logging or editing a swim (as typed). */
export interface SwimDraft {
  id?: string; // missing for a new swim
  date: string; // "2026-12-11"
  minutes: string; // e.g. "60"
  metres: string; // optional, e.g. "1500"
  name: string;
  note: string;
}

/** A new swim; with a plan for that day, its time, distance and name are filled in. */
export function newSwimDraft(date: string, plan?: PlannedRun): SwimDraft {
  return {
    date,
    minutes: plan?.minutes ? String(plan.minutes) : '',
    metres: plan && !plan.minutes && plan.distance ? String(Math.round(plan.distance * 1000)) : '',
    name: plan?.name ?? '',
    note: '',
  };
}

/** The form filled in with a swim that was logged before. */
export const swimDraftFor = (r: Run): SwimDraft => ({
  id: r.id,
  date: localDay(runDate(r)),
  minutes: r.stats.duration ? String(Math.round(r.stats.duration / 60)) : '',
  metres: r.stats.distance ? String(Math.round(r.stats.distance)) : '',
  name: r.name ?? '',
  note: r.note ?? '',
});

const localDay = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/**
 * Checks the form and makes the swim to save, or returns an error text.
 * `old` is the swim being edited (keeps its id and import time).
 */
export function swimFromDraft(d: SwimDraft, id: string, now = Date.now(), old?: Run): Run | string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date)) return 'Please choose a date.';
  const minutes = d.minutes.trim() ? Number(d.minutes.replace(',', '.')) : 0;
  const metres = d.metres.trim() ? Number(d.metres.replace(',', '.')) : 0;
  if (!(minutes >= 0 && minutes < 1500)) return 'Please enter the time in minutes, for example 60.';
  if (!(metres >= 0 && metres < 50_000)) return 'Please enter the distance in metres, for example 1500.';
  if (!minutes && !metres) return 'Please enter how long you swam (or how far).';
  return {
    id: old?.id ?? id,
    source: 'manual',
    fileName: '',
    importedAt: old?.importedAt ?? now,
    // No clock time is logged: noon on that day, so it always lands on the right day.
    startTime: new Date(d.date + 'T12:00').getTime(),
    name: d.name.trim() || undefined,
    note: d.note.trim() || undefined,
    type: 'Swim',
    segments: [],
    hasTime: false,
    stats: { distance: Math.round(metres), duration: minutes ? Math.round(minutes * 60) : undefined },
  };
}

const QUICK_MIN = [30, 45, 60, 90];

/** The form to log (or edit) a swim; laid out like the plan form. */
export function swimFormHtml(d: SwimDraft, error = ''): string {
  const chips = QUICK_MIN.map((m) => `<button type="button" class="km-chip" data-action="swim-pick" data-min="${m}">${m}</button>`).join('');
  return `
    <button class="back" data-action="close-swim">${icons.left}Back</button>
    <h1>${d.id ? 'Edit swim' : 'Log a swim'}</h1>
    <input class="name-field" form="swim-form" type="text" name="name" value="${esc(d.name)}" placeholder="Add a name" aria-label="Name (optional)" maxlength="60" autocomplete="off">
    <form class="plan-form" id="swim-form" data-form="swim" novalidate>
      <div class="form-section">
        <div class="form-row">
          <label class="form-label" for="swim-min">Time</label>
          <div class="km-stepper">
            <button type="button" class="step-btn" data-action="swim-step" data-step="-5" aria-label="5 minutes less">−</button>
            <span class="km-field"><input id="swim-min" type="number" name="minutes" inputmode="numeric" step="1" min="1" value="${esc(d.minutes)}" placeholder="0"><span aria-hidden="true">min</span></span>
            <button type="button" class="step-btn" data-action="swim-step" data-step="5" aria-label="5 minutes more">+</button>
          </div>
        </div>
        <div class="km-chips">${chips}</div>
      </div>
      <div class="form-section">
        <div class="form-row">
          <label class="form-label" for="swim-m">Distance <span class="muted small">optional</span></label>
          <span class="km-field swim-metres"><input id="swim-m" type="number" name="metres" inputmode="numeric" step="25" min="0" value="${esc(d.metres)}" placeholder="0"><span aria-hidden="true">m</span></span>
        </div>
      </div>
      <div class="form-section">
        <div class="form-row">
          <label class="form-label" for="swim-date">When</label>
          <input class="date-field" id="swim-date" type="date" name="date" value="${esc(d.date)}" required>
        </div>
      </div>
      <div class="form-section">
        <label class="form-label" for="swim-note">Note <span class="muted small">optional</span></label>
        <textarea class="swim-note" id="swim-note" name="note" rows="3" maxlength="1000">${esc(d.note)}</textarea>
      </div>
      ${error ? `<p class="form-error" role="alert">${esc(error)}</p>` : ''}
      <button class="btn btn-primary btn-save" type="submit">${d.id ? 'Save changes' : 'Save swim'}</button>
      ${d.id ? `<button class="btn btn-danger" type="button" data-action="delete-run">Delete this swim</button>` : ''}
    </form>`;
}

/** A logged swim: title, date, time / distance / pace per 100 m, the plan line and the note. */
export function swimDetailHtml(run: Run, plan?: PlannedRun): string {
  const date = new Date(runDate(run));
  const dateText = date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const title = run.name ? esc(run.name) : date.toLocaleDateString('en-GB', { weekday: 'long' }) + ' swim';
  const { distance, duration: secs } = run.stats;
  const tile = (value: string, unit: string) =>
    `<div class="stat"><span class="stat-value">${value}</span><span class="muted small">${unit}</span></div>`;
  const did = [secs ? `${Math.round(secs / 60)} min` : '', distance ? `${distance} m` : ''].filter(Boolean).join(', ');
  return `
    <button class="back" data-action="back">${icons.left}Back</button>
    <header class="run-head">
      <div><h1>${title}</h1><div class="muted">${dateText}</div></div>
      <span class="chip" style="background: ${typeColor('Swim')}; color: ${typeOnColor('Swim')}">Swim</span>
    </header>
    <div class="stats stats-3">
      ${tile(secs ? duration(secs) : '–', 'time')}
      ${tile(distance ? String(distance) : '–', 'm')}
      ${tile(distance && secs ? pace((secs / distance) * 100) : '–', 'min/100 m')}
    </div>
    ${plan ? `<p class="plan-line">Planned <strong>${planAmountText(plan)}</strong> · swam <strong>${did}</strong></p>` : ''}
    ${run.note ? `<p class="note">${esc(run.note).replace(/\n/g, '<br>')}</p>` : ''}
    <button class="btn btn-ghost" data-action="edit-swim">Edit swim</button>`;
}
