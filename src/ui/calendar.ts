// The calendar used on all three pages. Two looks:
// - "activity" (Runs): no dates, a coloured dot for each day with a run.
// - "detailed" (Today, Plan): dates, filled circles for runs, rings for planned runs.
// It folds between the current week and a whole month.

import type { Run } from '../model/run';
import type { PlannedRun } from '../model/plan';
import { dayKey, monthGrid, startOfWeek, weekDays } from '../analysis/weeks';
import { onlyRuns, onlySwims, runDay } from '../analysis/plans';
import { isSwim } from '../model/run';
import { formatPlanTotal, km, monthTitle, planAmountText, shortDate, swimCount, weekLabel } from './format';
import { typeColor, typeOnColor } from './colors';
import { icons } from './icons';
import { weekBarHtml } from './planTrail';

/** For screen readers: "run, 8.20 km" or "swim". */
const doneLabel = (r: Run) => (isSwim(r) ? 'swim' : `run, ${km(r.stats.distance)} km`);

export type CalendarId = 'runs' | 'today' | 'plan';

export interface CalendarView {
  year: number;
  month: number; // 0 = January
  open: boolean; // true = whole month, false = one week
  /** Which week is shown when folded: 0 = this week, 1 = next week, -1 = last week… */
  week?: number;
}

/** Monday of the week shown when the calendar is folded. */
export function shownMonday(view: CalendarView, now: number): Date {
  const monday = startOfWeek(now);
  return new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 7 * (view.week ?? 0));
}

export interface CalendarInput {
  id: CalendarId;
  look: 'activity' | 'detailed';
  view: CalendarView;
  runs: Run[];
  plans: PlannedRun[];
  now: number;
  /** Today page only: the day shown in the big card (tapping a day picks it). Default: today. */
  picked?: string;
}

export function calendarHtml({ id, look, view, runs, plans, now, picked }: CalendarInput): string {
  const today = dayKey(now);
  const monday = shownMonday(view, now);
  const days = view.open ? monthGrid(view.year, view.month) : weekDays(monday);
  const runsByDay = new Map<string, Run[]>();
  for (const r of runs) runsByDay.set(runDay(r), [...(runsByDay.get(runDay(r)) ?? []), r]);
  const plansByDay = new Map<string, PlannedRun>();
  for (const p of plans) if (!p.skipped && !plansByDay.has(p.date)) plansByDay.set(p.date, p);

  const cells = days
    .map((d) => {
      const k = dayKey(d);
      const dim = view.open && d.getMonth() !== view.month;
      const dayRuns = runsByDay.get(k);
      return look === 'activity'
        ? activityCell(k, today, dim, dayRuns)
        : id === 'today'
          ? pickCell(d, k, today, picked ?? today, dim, dayRuns, plansByDay.get(k))
          : detailedCell(d, k, today, dim, dayRuns, plansByDay.get(k));
    })
    .join('');

  // Folded: a line under the days with the km. A week still to come: the planned km. This week
  // or an earlier one: km run "of" the km planned (just the km run when nothing was planned).
  const shownWeek = new Set(days.map(dayKey));
  // Swims never add to the km; they are counted apart ("1 of 3 swims").
  const ranKm = onlyRuns(runs).filter((r) => shownWeek.has(runDay(r))).reduce((s, r) => s + r.stats.distance, 0);
  const allWeekPlans = plans.filter((p) => shownWeek.has(p.date) && !p.skipped);
  const weekPlans = allWeekPlans.filter((p) => !isSwim(p));
  const swimsPlanned = allWeekPlans.length - weekPlans.length;
  const swimsDone = onlySwims(runs).filter((r) => shownWeek.has(runDay(r))).length;
  const plannedKm = weekPlans.reduce((s, p) => s + p.distance, 0);
  const plannedMin = weekPlans.reduce((s, p) => s + (p.minutes ?? 0), 0);
  const plannedText = formatPlanTotal(plannedKm, plannedMin); // "13 km + 45 min"
  const weekKmText =
    (view.week ?? 0) > 0
      ? `${plannedText} planned`
      : plannedKm > 0
        ? `${km(ranKm)} of ${plannedText}`
        : plannedMin > 0
          ? `${km(ranKm)} km · ${plannedText} planned`
          : `${km(ranKm)} km`;
  const future = (view.week ?? 0) > 0;
  const swimText = future
    ? swimsPlanned ? swimCount(swimsPlanned) : ''
    : swimsPlanned ? `${swimsDone} of ${swimCount(swimsPlanned)}` : swimsDone ? swimCount(swimsDone) : '';
  // A future week with only swims planned: just "2 swims planned".
  const runText = future && !plannedKm && !plannedMin && swimsPlanned ? '' : weekKmText;
  const weekText = [runText, swimText ? swimText + (runText || !future ? '' : ' planned') : ''].filter(Boolean).join(' · ');
  const current = new Date(now);
  const awayFromToday =
    (view.open ? view.year !== current.getFullYear() || view.month !== current.getMonth() : (view.week ?? 0) !== 0) ||
    (picked !== undefined && picked !== today); // Today page: another day is picked
  const unit = view.open ? 'month' : 'week';
  const btn = (action: string, label: string, content: string, cls = 'icon-btn') =>
    `<button class="${cls}" data-action="${action}" data-cal="${id}" aria-label="${label}">${content}</button>`;

  const title = view.open
    ? `<span class="cal-title">${monthTitle(view.year, view.month)}</span>`
    : `<span class="cal-title is-week">${weekLabel(monday, startOfWeek(now))}</span>`;
  const head = `${btn('cal-prev', `Previous ${unit}`, icons.left)}${title}${btn('cal-next', `Next ${unit}`, icons.right)}
       ${awayFromToday ? btn('cal-today', `Back to this ${unit}`, 'Today', 'cal-today') : ''}`;
  const toggle = btn(
    'cal-toggle',
    view.open ? 'Show this week only' : 'Show the whole month',
    view.open ? icons.up : icons.down,
    'icon-btn cal-toggle',
  );

  return `
    <section class="card cal cal-${look}${id === 'plan' ? ' cal-sticky' : ''}" data-cal-id="${id}">
      <div class="cal-head">${head}${toggle}</div>
      <div class="cal-grid cal-dow" aria-hidden="true"><span>M</span><span>T</span><span>W</span><span>T</span><span>F</span><span>S</span><span>S</span></div>
      <div class="cal-grid">${cells}</div>
      ${view.open ? '' : `<div class="muted small cal-week-km">${weekText}</div>`}
      ${id === 'today' && !view.open ? weekBarHtml(runs, plans.filter((p) => shownWeek.has(p.date)), monday) : ''}
    </section>`;
}

/** Runs page: just dots (a tiny grey one for every day without a run, future days too), no dates and no plans. */
function activityCell(k: string, today: string, dim: boolean, dayRuns?: Run[]): string {
  const dimClass = dim ? ' is-dim' : '';
  if (dayRuns) {
    const label = `${shortDate(dayRuns[0].startTime ?? dayRuns[0].importedAt)}: ${dayRuns.length} activit${dayRuns.length > 1 ? 'ies' : 'y'}`;
    return `<span class="cal-cell"><button class="cal-hit" data-action="open-run" data-id="${dayRuns[0].id}" aria-label="${label}"><span class="cal-dot is-run${dimClass}" style="--c: ${typeColor(dayRuns[0].type)}"></span></button></span>`;
  }
  return `<span class="cal-cell"><span class="cal-dot${k === today ? ' is-today' : ''}${dimClass}"></span></span>`;
}

/** Today and Plan pages: dates, runs as filled circles, plans as rings; tap an empty day (today or later) to plan a run. */
function detailedCell(d: Date, k: string, today: string, dim: boolean, dayRuns?: Run[], plan?: PlannedRun): string {
  const n = d.getDate();
  const classes = ['cal-day', dim ? 'is-dim' : '', k === today ? 'is-today' : ''].filter(Boolean).join(' ');
  let inner: string;
  if (dayRuns) {
    const r = dayRuns[0];
    inner = `<button data-date="${k}" class="${classes} is-run" style="--c: ${typeColor(r.type)}; --on: ${typeOnColor(r.type)}" data-action="open-run" data-id="${r.id}" aria-label="${shortDate(d.getTime())}: ${doneLabel(r)}">${n}</button>`;
  } else if (plan) {
    const missed = k < today ? ' is-missed' : '';
    // Plans can also be dragged to another day (see calendarDrag.ts).
    inner = `<button data-date="${k}" class="${classes} is-plan${missed}" style="--c: ${typeColor(plan.type)}" data-action="edit-plan" data-id="${plan.id}" data-drag-plan="${plan.id}" aria-label="${shortDate(d.getTime())}: planned ${planAmountText(plan)} ${plan.type ?? ''}">${n}</button>`;
  } else if (k >= today) {
    // An empty day from today on: tap to plan a run on that date.
    inner = `<button data-date="${k}" class="${classes} is-free" data-action="new-plan-on" aria-label="${shortDate(d.getTime())}: plan an activity">${n}</button>`;
  } else {
    inner = `<span data-date="${k}" class="${classes}">${n}</span>`;
  }
  return `<span class="cal-cell is-detailed">${inner}<span class="cal-mark"></span></span>`;
}

/**
 * Today page: every day is a button that picks it (the big card then shows that day). Runs and
 * plans look the same as on Plan; plans can still be dragged. The picked day gets a dark ring.
 */
function pickCell(d: Date, k: string, today: string, picked: string, dim: boolean, dayRuns?: Run[], plan?: PlannedRun): string {
  const classes = ['cal-day', dim ? 'is-dim' : '', k === today ? 'is-today' : '', k === picked && picked !== today ? 'is-picked' : ''];
  let style = '';
  let drag = '';
  let label = shortDate(d.getTime());
  if (dayRuns) {
    classes.push('is-run');
    style = ` style="--c: ${typeColor(dayRuns[0].type)}; --on: ${typeOnColor(dayRuns[0].type)}"`;
    label += `: ${doneLabel(dayRuns[0])}`;
  } else if (plan) {
    classes.push('is-plan');
    if (k < today) classes.push('is-missed');
    style = ` style="--c: ${typeColor(plan.type)}"`;
    drag = ` data-drag-plan="${plan.id}"`;
    label += `: planned ${planAmountText(plan)} ${plan.type ?? ''}`;
  }
  const cls = classes.filter(Boolean).join(' ');
  return `<span class="cal-cell is-detailed"><button data-date="${k}" class="${cls}"${style} data-action="pick-day"${drag} aria-label="${label}" aria-pressed="${k === picked}">${d.getDate()}</button><span class="cal-mark"></span></span>`;
}
