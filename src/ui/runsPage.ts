// The Runs page: distance per week (each run a block), then every run as a postcard.
// Builds HTML text; clicks are handled in main.ts through `data-action` attributes.

import { isSwim, type Run } from '../model/run';
import { onlyRuns } from '../analysis/plans';
import { runDate } from '../storage/db';
import { startOfWeek } from '../analysis/weeks';
import { duration, esc, hoursMinutes, km, monthTitle, pace, swimAmount, swimCount, swimFacts } from './format';
import { routeThumb } from './routeThumb';
import { statsSlidesHtml } from './statsPage';
import { icons } from './icons';
import { typeColor, typeOnColor } from './colors';

/** What the weekly chart measures: kilometres or running time. */
export type ChartMetric = 'distance' | 'time';

export function runsPageHtml(runs: Run[], now = Date.now(), metric: ChartMetric = 'distance', slide = 0): string {
  if (runs.length === 0) {
    return `
      <header class="page-head"><h1>Done</h1><span class="head-buttons">${swimButton()}${importButton()}</span></header>
      <section class="card empty">
        <p><strong>No runs yet.</strong></p>
        <p class="muted">Export a run as a GPX or FIT file (for example with WorkoutGPX, or from Runna or Garmin), save it to Files, then import it here. You can pick many files at once.</p>
      </section>`;
  }
  return `
    <header class="page-head"><h1>Done</h1><span class="head-buttons">${swimButton()}${importButton()}</span></header>
    ${pagerHtml([`<section class="stats-slide">${weekChartHtml(runs, now, metric)}</section>`, ...statsSlidesHtml(runs, now)], slide)}
    ${listHtml(runs)}`;
}

/** Log a swim by hand (swims have no file to import). */
const swimButton = () => `<button class="btn btn-light btn-small" data-action="log-swim">+ Swim</button>`;

/**
 * The top of the Done page: the weekly chart, and the stats next to it (This year, Weeks, Bests).
 * Swipe sideways (or tap a dot) to see them (2026-12-11, instead of a separate Stats page).
 * The height follows the slide you're on (main.ts sets it), so the list below moves smoothly.
 */
const SLIDE_NAMES = ['Weekly chart', 'This year', 'Last 18 weeks', 'Personal bests'];
function pagerHtml(slides: string[], slide: number): string {
  const dots = slides
    .map((_, i) => `<button class="pager-dot${i === slide ? ' is-active' : ''}" data-action="stats-slide" data-i="${i}" aria-label="${SLIDE_NAMES[i]}" aria-pressed="${i === slide}"></button>`)
    .join('');
  return `
    <div class="stats-pager done-pager">${slides.join('')}</div>
    <div class="pager-dots">${dots}</div>`;
}

const importButton = () =>
  `<button class="btn btn-primary btn-small" data-action="import">${icons.import}Import</button>`;

/**
 * Distance (or time) per week for the last 8 weeks. Each run or swim is its
 * own block in its type colour, stacked; the week's total on top. The two
 * words in the header switch between distance and time.
 * Swims are in since 2026-12-11: a swim logged without a distance (or without a time)
 * can't be a block in that view, so its week gets a small aqua dot on top instead
 * ("there was more, but we don't know how much").
 */
function weekChartHtml(runs: Run[], now: number, metric: ChartMetric): string {
  const COUNT = 8;
  const BAR_AREA = 110; // px for the biggest week
  // How much one run counts: km, or hours of running time (0 if the run has no times).
  const amount = (r: Run) => (metric === 'time' ? (r.stats.duration ?? 0) / 3600 : r.stats.distance / 1000);
  const thisMonday = startOfWeek(now);
  const weeks = Array.from({ length: COUNT }, (_, i) => {
    const start = new Date(thisMonday.getFullYear(), thisMonday.getMonth(), thisMonday.getDate() - 7 * (COUNT - 1 - i));
    return { start, runs: [] as Run[], total: 0, unknown: false };
  });
  for (const r of runs) {
    const week = weeks.find((w) => w.start.getTime() === startOfWeek(runDate(r)).getTime());
    if (week && amount(r) > 0) {
      week.runs.push(r);
      week.total += amount(r);
    } else if (week && isSwim(r)) week.unknown = true;
  }
  // The scale never goes below 20 km or 2 hours, so a quiet week looks quiet.
  const max = Math.max(metric === 'time' ? 2 : 20, ...weeks.map((w) => w.total));
  // Week total on top of the bar: "12" km or "1:45" hours.
  const totalText = (t: number) => (t < 0.01 ? '' : metric === 'time' ? hoursMinutes(t * 3600) : String(Math.round(t)));
  const cols = weeks
    .map((w, i) => {
      const showMonth = i === 0 || w.start.getMonth() !== weeks[i - 1].start.getMonth();
      const label = showMonth ? w.start.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : String(w.start.getDate());
      const blocks = [...w.runs]
        .sort((a, b) => runDate(b) - runDate(a)) // oldest run at the bottom
        .map((r) => `<span class="stack-block" style="--c: ${typeColor(r.type)}; height: ${Math.max(3, Math.round((amount(r) / max) * BAR_AREA) - 3)}px"></span>`)
        .join('');
      return `
        <div class="stack-col${i === COUNT - 1 ? ' is-current' : ''}">
          <span class="bar-value">${totalText(w.total)}</span>${w.unknown ? `<span class="stack-more" title="A swim without a ${metric === 'time' ? 'time' : 'distance'}"></span>` : ''}${blocks}
          <span class="bar-label">${label}</span>
        </div>`;
    })
    .join('');
  const switchBtn = (m: ChartMetric, text: string) =>
    `<button class="metric-switch${m === metric ? ' is-active' : ''}" data-action="chart-metric" data-metric="${m}" aria-pressed="${m === metric}">${text}</button>`;
  const note = metric === 'time' ? 'hours per week' : 'km per week';
  const aria = metric === 'time' ? 'Running time per week' : 'Kilometres per week';
  return `
    <section class="week-chart">
      <div class="row-between list-head"><span class="metric-switches">${switchBtn('distance', 'Distance')}${switchBtn('time', 'Time')}</span><span class="muted small">${note}</span></div>
      <div class="stack-chart" role="img" aria-label="${aria} for the last 8 weeks, each run a block">${cols}</div>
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
  return groups.map((g) => groupHtml(g)).join('');
}

function groupHtml(inMonth: Run[]): string {
  const d = new Date(runDate(inMonth[0]));
  // Swims are counted apart and never add to the km: "4 runs · 32.70 km · 2 swims".
  const runs = onlyRuns(inMonth);
  const swims = inMonth.length - runs.length;
  const total = runs.reduce((s, r) => s + r.stats.distance, 0);
  const runText = runs.length ? `${runs.length} run${runs.length > 1 ? 's' : ''} · ${km(total)} km` : '';
  const summary = [runText, swims ? swimCount(swims) : ''].filter(Boolean).join(' · ');
  return `
    <div class="row-between list-head"><strong>${monthTitle(d.getFullYear(), d.getMonth())}</strong><span class="muted small">${summary}</span></div>
    <ul class="postcards">${inMonth.map((r) => `<li>${postcardHtml(r)}</li>`).join('')}</ul>`;
}

/**
 * A finished run as half a ticket in an envelope (chosen 2026-12-10, canvas "Flipped A"):
 * the planned run was a ticket; once run, its stub is torn off and the other half,
 * in the run's colour with the date and the route drawing, goes into a white envelope.
 * The envelope shows the name (if any, as the title) and the km.
 * (The function keeps its old name: it is used on Runs and on Today's "Recent runs".)
 */
export function postcardHtml(r: Run): string {
  const route = routeThumb(r.segments); // empty for a swim: its ticket just shows the date (user's choice, 2026-12-11)
  const date = new Date(runDate(r)).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  const paceText = r.stats.pace !== undefined ? `${pace(r.stats.pace)}/km` : r.hasTime ? '' : 'route only';
  const facts = [paceText, r.stats.duration !== undefined ? duration(r.stats.duration) : ''].filter(Boolean).join(' · ');
  // With a name, the name is the title and the km sits quietly under it.
  const swimA = swimAmount(r);
  const text = isSwim(r)
    ? r.name
      ? `<span class="postcard-name">${esc(r.name)}</span>
        <span class="postcard-facts">${swimFacts(r, true)}</span>`
      : `<span class="postcard-km"><strong>${swimA.num}</strong> ${swimA.unit}</span>
        <span class="postcard-facts">${swimFacts(r)}</span>`
    : r.name
    ? `<span class="postcard-name">${esc(r.name)}</span>
        <span class="postcard-facts"><strong>${km(r.stats.distance)}</strong> km${paceText ? ` · ${paceText}` : ''}</span>`
    : `<span class="postcard-km"><strong>${km(r.stats.distance)}</strong> km</span>
        <span class="postcard-facts">${facts}</span>`;
  return `
    <button class="postcard" data-action="open-run" data-id="${r.id}" style="--c: ${typeColor(r.type)}; --on: ${typeOnColor(r.type)}">
      <span class="postcard-ticket">
        <span class="postmark">${date}</span>
        <svg class="postcard-route" viewBox="0 0 40 40" aria-hidden="true"><path d="${route}"/></svg>
      </span>
      <span class="postcard-envelope">
        ${text}
      </span>
    </button>`;
}
