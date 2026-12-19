// The Plan page (calendar + upcoming planned runs) and the form to add or edit one.

import type { Run, RunType } from '../model/run';
import type { PlannedRun, PlanWorkout, WorkoutStep } from '../model/plan';
import { codeFromLink, isRepeat, KIND_LABEL, drawSeconds, stepAmount, stepName, workoutItems, workoutTotal, type WorkoutItem } from '../analysis/workout';
import { workoutBarsHtml } from './workoutBars';
import { dayKey, startOfWeek } from '../analysis/weeks';
import { isPlanDone, plansByWeek } from '../analysis/plans';
import { isSwim } from '../model/run';
import { calendarHtml, type CalendarView } from './calendar';
import { esc, formatPlanKm, formatPlanTotalWithSwims, planAmount, planMinutes, weekLabel } from './format';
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
  workout?: PlanWorkout; // made in the builder or imported from Zoned, shown at the top of the form
  wk?: WorkoutUi; // the builder's state on screen (not saved)
}

/** The workout builder's state on screen: the block being changed, or "Select" mode with the ticked blocks. */
export interface WorkoutUi {
  sel?: string; // path of the block being changed (see analysis/workout.ts)
  select?: boolean; // "Select" mode: tick top-level blocks, then make them a repeat
  checked?: number[];
  count?: number; // "Repeat 6×" in Select mode
  view?: boolean; // only to read (the plan's info page): no buttons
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
  workout: p.workout ? { items: workoutItems(p.workout), link: p.workout.link } : undefined, // (old imports are converted)
});

/** The Plan page title with its buttons: Import (a Zoned plan .json or workout .fit, see zonedPlan.ts / fitWorkout.ts) and + Plan. */
const planHeadHtml = () =>
  `<header class="page-head"><h1>Plan</h1><span class="head-buttons">` +
  `<button class="btn btn-light btn-small" data-action="import-zoned" aria-label="Import a plan or workout from Zoned">${icons.import}Import</button>` +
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
        style="${ticketVars(p.type)}">${ticketInner(planAmount(p), p.name ? esc(p.name) : dateText(p.date), sub, p.type, ticketBars(p.workout, p.type))}</button></li>`;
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
function ticketInner(amount: { num: string; unit: string }, title: string, sub: string, type?: RunType, bars = ''): string {
  return `
      <span class="ticket-stub"><span class="stub-km${amount.num.length > 4 ? ' is-long' : ''}">${amount.num}</span>${amount.unit ? `<span class="stub-unit">${amount.unit}</span>` : ''}</span>
      <span class="ticket-tear" aria-hidden="true"></span>
      <span class="run-text"><span class="ticket-date">${title}</span><span class="muted small">${sub}</span>${bars}</span>
      ${type ? `<span class="ticket-type">${type}</span>` : ''}`;
}

/** The ticket at the top of the plan form; redrawn live while you fill in the form. */
export function planPreviewHtml(draft: PlanDraft, now = Date.now()): string {
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(draft.date);
  const value = Number((draft.by === 'time' ? draft.minutes : draft.distance).replace(',', '.'));
  const amount =
    value > 0 ? (draft.by === 'time' ? planMinutes(Math.round(value)) : { num: formatPlanKm(value), unit: 'km' }) : { num: '–', unit: draft.by === 'time' ? 'min' : 'km' };
  const name = draft.name.trim();
  const title = name ? esc(name) : valid ? dateText(draft.date) : 'Pick a day';
  const sub = valid ? (name ? shortDay(draft.date) : relativeDay(draft.date, dayKey(now))) : '';
  const type = draft.type || undefined;
  return `<div class="card plan-ticket ticket-preview" style="${ticketVars(type)}">${ticketInner(amount, title, sub, type, ticketBars(draft.workout, type))}</div>`;
}

const QUICK_KM = [5, 8, 10, 15, 21.1];
const QUICK_MIN = [30, 45, 60, 90];

/** The workout's small bars on a white ticket: hard blocks in the type colour (near-black without a type). */
const ticketBars = (w: PlanWorkout | undefined, type?: RunType) => (w ? workoutBarsHtml(workoutItems(w), type ? typeColor(type) : 'var(--heading)') : '');

// ---- The workout builder (canvas rows "Interval workouts" C + "how to add repeats" 3, 2026-12-11) ----
// A lane of blocks from top to bottom: height = time, width = zone. Tap a block to change it.
// "Select" → tick blocks → "Repeat 6×" → Done puts them in a repeat box (+/− for the count).

/** Block width per zone, in % of the lane (no zone = 60%). */
const ZONE_W = [60, 42, 54, 68, 84, 100];

/** One block in the lane: its bar, "3 min Hard", the zone; in Select mode a tick box (top level only). */
function blockHtml(s: WorkoutStep, path: string, ui: WorkoutUi, top?: number, between = false): string {
  const h = Math.min(90, Math.round(26 + (drawSeconds(s) / 60) * 2.2));
  const checkable = ui.select && top !== undefined;
  const checked = checkable && ui.checked?.includes(top!);
  const selected = !ui.select && ui.sel === path;
  const action = checkable ? `data-action="wk-check" data-i="${top}"` : ui.select ? 'disabled' : `data-action="wk-pick" data-path="${path}"`;
  const tag = ui.view ? 'div' : 'button'; // on the info page a block is just shown
  return `
        <${tag} ${ui.view ? '' : 'type="button" '}class="wk-row${selected ? ' is-selected' : ''}" ${ui.view ? '' : action}>
          <span class="wk-bar-col"><span class="wk-bar k-${s.kind}" style="width: ${ZONE_W[s.zone ?? 0]}%; height: ${h}px"></span></span>
          <span class="wk-label k-${s.kind}"><b>${stepAmount(s)}</b> ${esc(stepName(s))}${between ? ' <span class="wk-between">between</span>' : ''}</span>
          ${s.zone ? `<span class="wk-zone">Z${s.zone}</span>` : ''}
          ${checkable ? `<span class="wk-check${checked ? ' is-on' : ''}" aria-hidden="true">${checked ? '✓' : ''}</span>` : ''}
        </${tag}>${selected ? editorHtml(s) : ''}`;
}

/** A list of blocks and repeat boxes. `box` = the path of the box they're in ('' = top level). */
function itemsHtml(items: WorkoutItem[], box: string, ui: WorkoutUi, part: 's' | 'b' = 's'): string {
  return items
    .map((it, i) => {
      const path = box ? `${box}.${part}${i}` : String(i);
      const top = box ? undefined : i;
      if (!isRepeat(it)) return blockHtml(it, path, ui, top, part === 'b');
      const checked = ui.select && top !== undefined && ui.checked?.includes(top);
      const links = ui.select || ui.view
        ? ''
        : `<div class="wk-rep-links"><button type="button" class="link" data-action="wk-add" data-path="${path}">+ Add to repeat</button>` +
          `<button type="button" class="link muted" data-action="wk-ungroup" data-path="${path}">Ungroup</button></div>`;
      return `
        <div class="wk-rep">
          <div class="wk-rep-count">${
            ui.view
              ? `<b>${it.count}×</b>`
              : `
            <button type="button" class="step-btn small" data-action="wk-count" data-path="${path}" data-step="1" aria-label="One more repeat">+</button>
            <b>${it.count}×</b>
            <button type="button" class="step-btn small" data-action="wk-count" data-path="${path}" data-step="-1" aria-label="One repeat less">−</button>`
          }
          </div>
          <div class="wk-rep-box">${itemsHtml(it.steps, path, ui)}${itemsHtml(it.between, path, ui, 'b')}${links}</div>
          ${top !== undefined && ui.select ? `<button type="button" class="wk-check${checked ? ' is-on' : ''}" data-action="wk-check" data-i="${top}" aria-label="Select this repeat">${checked ? '✓' : ''}</button>` : ''}
        </div>`;
    })
    .join('');
}

/** Changing one block: kind, time or distance, zone, name; move, delete, done. */
function editorHtml(s: WorkoutStep): string {
  const kinds = (Object.keys(KIND_LABEL) as WorkoutStep['kind'][])
    .map((k) => `<button type="button" class="wk-chip${s.kind === k ? ' is-on' : ''}" data-action="wk-kind" data-kind="${k}">${KIND_LABEL[k]}</button>`)
    .join('');
  const unit = (u: 'time' | 'dist', text: string) =>
    `<button type="button" class="metric-switch${(u === 'dist') === !!s.metres ? ' is-active' : ''}" data-action="wk-unit" data-unit="${u}">${text}</button>`;
  const zones = [0, 1, 2, 3, 4, 5]
    .map((z) => `<button type="button" class="wk-zone-pick${(s.zone ?? 0) === z ? ' is-on' : ''}" data-action="wk-zone" data-zone="${z}" aria-label="${z ? `Zone ${z}` : 'No zone'}">${z || '–'}</button>`)
    .join('');
  return `
        <div class="wk-editor">
          <div class="wk-chips">${kinds}</div>
          <div class="form-row">
            <span class="form-label plan-by">${unit('time', 'Time')}${unit('dist', 'Distance')}</span>
            <div class="km-stepper">
              <button type="button" class="step-btn" data-action="wk-amount" data-step="-1" aria-label="Less">−</button>
              <span class="wk-amount">${stepAmount(s)}</span>
              <button type="button" class="step-btn" data-action="wk-amount" data-step="1" aria-label="More">+</button>
            </div>
          </div>
          <div class="form-row"><span class="form-label">Zone</span><span class="wk-zones">${zones}</span></div>
          <input class="wk-name" data-wk-name type="text" value="${esc(s.name)}" placeholder="Name (optional), e.g. Hill" maxlength="40" autocomplete="off" enterkeyhint="done">
          <div class="wk-editor-actions">
            <button type="button" class="link" data-action="wk-move" data-step="-1">↑ Up</button>
            <button type="button" class="link" data-action="wk-move" data-step="1">↓ Down</button>
            <button type="button" class="link muted" data-action="wk-delete">Delete</button>
            <button type="button" class="link wk-done" data-action="wk-done">Done</button>
          </div>
        </div>`;
}

/** The Workout section: the lane, + Add block, Select mode, the Zoned link. Without a workout: "+ Add". */
export function workoutHtml(w: PlanWorkout | undefined, ui: WorkoutUi = {}, type?: RunType): string {
  if (!w) return '';
  const items = workoutItems(w);
  const n = ui.checked?.length ?? 0;
  const bottom = ui.view
    ? ''
    : ui.select
    ? `<div class="wk-select-bar">
          <span>${n ? `${n} selected` : 'Tick what to repeat'}</span>
          <span class="wk-select-count">
            <button type="button" data-action="wk-rep-count" data-step="-1" aria-label="One repeat less">−</button><b>${ui.count ?? 6}×</b><button type="button" data-action="wk-rep-count" data-step="1" aria-label="One repeat more">+</button>
          </span>
          <button type="button" class="wk-group" data-action="wk-group"${n ? '' : ' disabled'}>Repeat</button>
        </div>`
    : `<button type="button" class="link wk-add" data-action="wk-add" data-path="">+ Add block</button>`;
  const link = w.link ? `<a class="wk-link" href="${esc(w.link)}" target="_blank" rel="noopener noreferrer">Read more on Zoned ›</a>` : '';
  // The Zoned code (e.g. VMA-001, or a pasted zoned.run link): fills in that workout from Zoned's library.
  const code = ui.select || ui.view ? '' : codeFieldHtml(codeFromLink(w.link));
  // From Zoned's library: what it's for and its tips, in English, with the credit the licence asks for.
  const about = (w.about || w.pace) && !ui.select
    ? `<div class="wk-about">
          ${w.pace ? `<p class="wk-pace">${w.pace.split('\n').map(esc).join('<br>')}</p>` : ''}
          ${w.about ? `<p>${esc(w.about)}</p>` : ''}
          ${w.tips?.length ? `<ul>${w.tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
          <p class="muted small">Workout by Zoned (zoned.run), CC BY 4.0</p>
        </div>`
    : '';
  return `
      <div class="form-section workout" style="--bar: ${type ? typeColor(type) : 'var(--heading)'}">
        <div class="form-row"><span class="form-label">Workout</span><span class="muted small">${workoutTotal(items)}${ui.view ? '' : ` · <button type="button" class="link" data-action="wk-select">${ui.select ? 'Cancel' : 'Select'}</button>`}</span></div>
        <div class="wk-lane">${itemsHtml(items, '', ui)}</div>
        ${bottom}
        ${about}
        ${code}
        ${link}
        ${ui.select || ui.view ? '' : '<button type="button" class="link muted wk-remove" data-action="wk-clear">Remove workout</button>'}
      </div>`;
}

/** The Zoned code field: type VMA-001 (or paste a zoned.run link) to get that workout from Zoned's library. */
const codeFieldHtml = (value: string) =>
  `<label class="wk-code"><span>Zoned code</span><input data-wk-code type="text" value="${esc(value)}" placeholder="e.g. VMA-001" maxlength="200" autocomplete="off" autocapitalize="characters" enterkeyhint="done"></label>`;

/** Without a workout: a small row at the end of the form to start one, or to fill one in from a Zoned code. */
const addWorkoutHtml = () => `
      <div class="form-section">
        <div class="form-row"><span class="form-label">Workout</span><button type="button" class="link" data-action="wk-start">+ Add</button></div>
        <p class="muted small wk-hint">Warm-up, intervals, cool-down… with times or distances. Or type a Zoned code:</p>
        ${codeFieldHtml('')}
      </div>`;

/**
 * A planned activity's info page (2026-12-19): opened by tapping a plan anywhere; only to read.
 * The ticket, the day, whether it's done, the workout with its pace, description and tips;
 * "Edit" opens the plan form.
 */
export function planViewHtml(p: PlannedRun, runs: Run[], now = Date.now()): string {
  const today = dayKey(now);
  const status = isPlanDone(runs, p) ? 'Done' : p.skipped ? 'Skipped' : p.date < today ? 'Not done' : relativeDay(p.date, today);
  return `
    <button class="back" data-action="close-plan">${icons.left}Back</button>
    <h1>${p.name ? esc(p.name) : isSwim(p) ? 'Planned swim' : 'Planned run'}</h1>
    <p class="muted plan-view-when">${dateText(p.date)} · ${status}</p>
    ${planPreviewHtml(draftFor(p), now)}
    ${p.workout ? `<div class="plan-view">${workoutHtml(p.workout, { view: true }, p.type)}</div>` : ''}
    <button class="btn btn-primary btn-save" data-action="plan-edit" data-id="${p.id}">Edit</button>`;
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
      ${workoutHtml(draft.workout, draft.wk, draft.type || undefined)}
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
      ${draft.workout ? '' : addWorkoutHtml()}
      ${error ? `<p class="form-error" role="alert">${esc(error)}</p>` : ''}
      <button class="btn btn-primary btn-save" type="submit">${draft.id ? 'Save changes' : 'Add to plan'}</button>
      ${draft.id ? `<button class="btn btn-danger" type="button" data-action="delete-plan">Delete planned activity</button>` : ''}
    </form>`;
}
