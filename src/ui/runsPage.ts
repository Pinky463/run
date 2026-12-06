// The Runs page: activity calendar, km per week, and the list of runs.
// Builds HTML text; clicks are handled in main.ts through `data-action` attributes.

import type { Run } from '../model/run';
import { runDate } from '../storage/db';
import type { PlannedRun } from '../model/plan';
import { weeklyKm } from '../analysis/weeks';
import { calendarHtml, type CalendarView } from './calendar';
import { duration, esc, km, monthTitle, pace, shortDate } from './format';
import { routeThumb } from './routeThumb';
import { icons } from './icons';
import { ticketStyle } from './colors';

export function runsPageHtml(runs: Run[], view: CalendarView, now = Date.now(), plans: PlannedRun[] = []): string {
  if (runs.length === 0) {
    return `
      <header class="page-head"><h1>Runs</h1>${importButton()}</header>
      <section class="card empty">
        <p><strong>No runs yet.</strong></p>
        <p class="muted">Export a run as a GPX file (for example with WorkoutGPX), save it to Files, then import it here.</p>
      </section>`;
  }
  return `
    <header class="page-head"><h1>Runs</h1>${importButton()}</header>
    ${calendarHtml({ id: 'runs', look: 'activity', view, runs, plans, now })}
    ${weekChartHtml(runs, now)}
    ${listHtml(runs)}`;
}

const importButton = () =>
  `<button class="btn btn-primary btn-small" data-action="import">${icons.import}Import</button>`;

/** Km per week for the last 8 weeks: one plain bar per week, current week highlighted, dashed average line. */
function weekChartHtml(runs: Run[], now: number): string {
  const weeks = weeklyKm(runs.map((r) => ({ date: runDate(r), distance: r.stats.distance })), now);
  const max = Math.max(10, ...weeks.map((w) => w.km));
  const avg = weeks.reduce((s, w) => s + w.km, 0) / weeks.length;
  const BAR_AREA = 100; // px for the tallest bar
  const bars = weeks
    .map((w, i) => {
      const current = i === weeks.length - 1;
      const showMonth = i === 0 || w.start.getMonth() !== weeks[i - 1].start.getMonth();
      const label = showMonth
        ? w.start.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
        : String(w.start.getDate());
      const h = Math.round((w.km / max) * BAR_AREA);
      return `
        <div class="bar-col${current ? ' is-current' : ''}">
          <span class="bar-value">${w.km >= 0.05 ? Math.round(w.km) : ''}</span>
          <span class="bar" style="height: ${h}px"></span>
          <span class="bar-label">${label}</span>
        </div>`;
    })
    .join('');
  return `
    <section class="week-chart">
      <div class="row-between list-head"><strong>Km per week</strong><span class="muted small">last 8 weeks · avg ${avg.toFixed(1)}</span></div>
      <div class="chart" role="img" aria-label="Kilometres per week for the last 8 weeks">
        <div class="chart-base"></div>
        <div class="chart-avg" style="bottom: calc(18px + ${Math.round((avg / max) * BAR_AREA)}px)"></div>
        <div class="chart-bars">${bars}</div>
      </div>
    </section>`;
}

/** All runs, newest first, grouped by month (not tied to the calendar). */
function listHtml(runs: Run[]): string {
  const groups: Run[][] = [];
  for (const r of runs) {
    const last = groups[groups.length - 1];
    const d = new Date(runDate(r));
    const ld = last && new Date(runDate(last[0]));
    if (ld && ld.getFullYear() === d.getFullYear() && ld.getMonth() === d.getMonth()) last.push(r);
    else groups.push([r]);
  }
  return groups.map(groupHtml).join('');
}

function groupHtml(inView: Run[]): string {
  const d = new Date(runDate(inView[0]));
  const title = monthTitle(d.getFullYear(), d.getMonth());
  const total = inView.reduce((s, r) => s + r.stats.distance, 0);
  const summary = `${inView.length} run${inView.length > 1 ? 's' : ''} · ${km(total)} km`;

  const rows = inView.map((r) => `<li>${runTicketHtml(r)}</li>`).join('');

  return `
    <div class="row-between list-head"><strong>${title}</strong><span class="muted small">${summary}</span></div>
    <ul class="plan-list">${rows}</ul>`;
}

/**
 * A run as a ticket, like the planned runs: km on a stub in the type colour,
 * a tear line, then the date (or name) once with time and pace, and a small
 * line drawing of the route.
 */
export function runTicketHtml(r: Run): string {
  const date = new Date(runDate(r)).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'long' });
  const title = r.name ? esc(r.name) : date;
  const parts = [r.name ? shortDate(runDate(r)) : ''];
  if (r.stats.duration !== undefined) parts.push(duration(r.stats.duration));
  if (r.stats.pace !== undefined) parts.push(`${pace(r.stats.pace)}/km`);
  if (!r.hasTime) parts.push('route only');
  return `
    <button class="card plan-row plan-ticket run-ticket" data-action="open-run" data-id="${r.id}" style="${ticketStyle(r.type)}">
      <span class="ticket-stub"><span class="stub-km">${(r.stats.distance / 1000).toFixed(1)}</span><span class="stub-unit">km</span></span>
      <span class="ticket-tear" aria-hidden="true"></span>
      <span class="run-text"><span class="ticket-date">${title}</span><span class="muted small">${parts.filter(Boolean).join(' · ')}</span></span>
      <svg class="ticket-route" viewBox="0 0 40 40" width="34" height="34" aria-hidden="true"><path d="${routeThumb(r.segments)}"/></svg>
    </button>`;
}
