// The Runs page: distance per week (each run a block), then every run as a postcard.
// Builds HTML text; clicks are handled in main.ts through `data-action` attributes.

import type { Run } from '../model/run';
import { runDate } from '../storage/db';
import { startOfWeek } from '../analysis/weeks';
import { duration, esc, km, monthTitle, pace } from './format';
import { routeThumb } from './routeThumb';
import { icons } from './icons';
import { typeColor, typeInk } from './colors';

export function runsPageHtml(runs: Run[], now = Date.now()): string {
  if (runs.length === 0) {
    return `
      <header class="page-head"><h1>Runs</h1>${importButton()}</header>
      <section class="card empty">
        <p><strong>No runs yet.</strong></p>
        <p class="muted">Export a run as a GPX or FIT file (for example with WorkoutGPX, or from Runna or Garmin), save it to Files, then import it here. You can pick many files at once.</p>
      </section>`;
  }
  return `
    <header class="page-head"><h1>Runs</h1><span class="head-buttons"><button class="btn btn-light btn-small" data-action="open-stats">Stats</button>${importButton()}</span></header>
    ${distanceChartHtml(runs, now)}
    ${listHtml(runs)}`;
}

const importButton = () =>
  `<button class="btn btn-primary btn-small" data-action="import">${icons.import}Import</button>`;

/**
 * Distance per week for the last 8 weeks. Each run is its own block in its
 * type colour, stacked; the week's total on top.
 */
function distanceChartHtml(runs: Run[], now: number): string {
  const COUNT = 8;
  const BAR_AREA = 110; // px for the biggest week
  const thisMonday = startOfWeek(now);
  const weeks = Array.from({ length: COUNT }, (_, i) => {
    const start = new Date(thisMonday.getFullYear(), thisMonday.getMonth(), thisMonday.getDate() - 7 * (COUNT - 1 - i));
    return { start, runs: [] as Run[], km: 0 };
  });
  for (const r of runs) {
    const week = weeks.find((w) => w.start.getTime() === startOfWeek(runDate(r)).getTime());
    if (week) {
      week.runs.push(r);
      week.km += r.stats.distance / 1000;
    }
  }
  const max = Math.max(20, ...weeks.map((w) => w.km));
  const avg = weeks.reduce((s, w) => s + w.km, 0) / COUNT;
  const cols = weeks
    .map((w, i) => {
      const showMonth = i === 0 || w.start.getMonth() !== weeks[i - 1].start.getMonth();
      const label = showMonth ? w.start.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : String(w.start.getDate());
      const blocks = [...w.runs]
        .sort((a, b) => runDate(b) - runDate(a)) // oldest run at the bottom
        .map((r) => `<span class="stack-block" style="--c: ${typeColor(r.type)}; height: ${Math.max(3, Math.round((r.stats.distance / 1000 / max) * BAR_AREA) - 3)}px"></span>`)
        .join('');
      return `
        <div class="stack-col${i === COUNT - 1 ? ' is-current' : ''}">
          <span class="bar-value">${w.km >= 0.05 ? Math.round(w.km) : ''}</span>${blocks}
          <span class="bar-label">${label}</span>
        </div>`;
    })
    .join('');
  return `
    <section class="week-chart">
      <div class="row-between list-head"><strong>Distance</strong><span class="muted small">km per week · avg ${avg.toFixed(1)}</span></div>
      <div class="stack-chart" role="img" aria-label="Kilometres per week for the last 8 weeks, each run a block">${cols}</div>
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

function groupHtml(inMonth: Run[]): string {
  const d = new Date(runDate(inMonth[0]));
  const total = inMonth.reduce((s, r) => s + r.stats.distance, 0);
  const summary = `${inMonth.length} run${inMonth.length > 1 ? 's' : ''} · ${km(total)} km`;
  return `
    <div class="row-between list-head"><strong>${monthTitle(d.getFullYear(), d.getMonth())}</strong><span class="muted small">${summary}</span></div>
    <ul class="postcards">${inMonth.map((r) => `<li>${postcardHtml(r)}</li>`).join('')}</ul>`;
}

/**
 * A finished run as a small postcard: the date like a postmark, a stamp in the
 * type colour, the route drawing as the picture, then km and pace.
 */
export function postcardHtml(r: Run): string {
  const date = new Date(runDate(r)).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  const facts = [r.stats.pace !== undefined ? `${pace(r.stats.pace)}/km` : r.hasTime ? '' : 'route only', r.stats.duration !== undefined ? duration(r.stats.duration) : '']
    .filter(Boolean)
    .join(' · ');
  return `
    <button class="card postcard" data-action="open-run" data-id="${r.id}" style="--c: ${typeColor(r.type)}; --ink: ${typeInk(r.type)}">
      <span class="postcard-top">
        <span class="postmark">${date}</span>
        <span class="stamp" title="${r.type ?? 'No type'}"></span>
      </span>
      <svg class="postcard-route" viewBox="0 0 40 40" aria-hidden="true"><path d="${routeThumb(r.segments)}"/></svg>
      <span class="postcard-km"><strong>${km(r.stats.distance)}</strong> km</span>
      <span class="muted small postcard-facts">${r.name ? `<span class="postcard-name">${esc(r.name)}</span>` : ''}${facts}</span>
    </button>`;
}
