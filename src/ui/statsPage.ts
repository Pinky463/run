// The Stats page (opened from Runs): totals this year, the last 18 weeks as
// squares, and personal bests.

import type { Run } from '../model/run';
import { daySquares, personalBests, yearTotals, type DaySquare, type TypeKey } from '../analysis/records';
import { PLAN_TYPES, typeColor } from './colors';
import { onlyRuns } from '../analysis/plans';
import { duration, km, swimCount } from './format';
import { icons } from './icons';

const TYPE_KEYS: TypeKey[] = [...PLAN_TYPES, 'none']; // run types, Swim, no type
const keyColor = (k: TypeKey) => typeColor(k === 'none' ? undefined : k);

export const STATS_SLIDES = ['This year', 'Weeks', 'Bests'];

/**
 * Three pages side by side that you swipe (or tap the pills) through:
 * this year's totals (runs and swims, since 2026-12-11), the last 18 weeks, personal bests (runs only).
 */
export function statsPageHtml(all: Run[], now = Date.now(), slide = 0): string {
  const year = new Date(now).getFullYear();
  const totals = yearTotals(all, year);
  const runs = onlyRuns(all);
  const weeks = daySquares(runs, now, 18);
  const runDays = weeks.flat().filter((d) => d.run !== undefined).length;
  const pills = STATS_SLIDES.map(
    (name, i) => `<button class="stats-pill${i === slide ? ' is-active' : ''}" data-action="stats-slide" data-i="${i}" aria-pressed="${i === slide}">${name}</button>`,
  ).join('');
  return `
    <button class="back" data-action="close-stats">${icons.left}Back</button>
    <h1>Stats</h1>
    <nav class="stats-pills" aria-label="Stats pages">${pills}</nav>

    <div class="stats-pager" data-slide="${slide}">
      <section class="stats-slide" aria-label="This year">
        <p class="stats-kicker">${year} · ${totals.count} run${totals.count === 1 ? '' : 's'}${totals.swims ? ` · ${swimCount(totals.swims)}` : ''}</p>
        ${totalHtml('Distance', km(totals.distance), 'km', totals.distance, (k) => totals.byType[k]?.distance ?? 0, totals.unknownDistance)}
        ${totalHtml('Time', hoursText(totals.seconds), '', totals.seconds, (k) => totals.byType[k]?.seconds ?? 0, totals.unknownTime)}
        ${legendHtml(TYPE_KEYS.filter((k) => totals.byType[k]))}
      </section>

      <section class="stats-slide" aria-label="Last 18 weeks">
        <p class="stats-kicker">Last 18 weeks · ${runDays} run day${runDays === 1 ? '' : 's'}</p>
        ${squaresHtml(weeks)}
        <p class="muted small stats-note">A square per day, Monday at the top. Tap a coloured day to open that run.</p>
      </section>

      <section class="stats-slide" aria-label="Personal bests">
        <p class="stats-kicker">Personal bests</p>
        ${bestsHtml(runs)}
        <p class="muted small stats-note">The fastest stretch of each distance inside any run, measured by GPS.</p>
      </section>
    </div>`;
}

/** "58 h 12 min" */
function hoursText(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.round((seconds % 3600) / 60);
  return h ? `${h} h ${m} min` : `${m} min`;
}

/**
 * A big number with a bar under it, split by type. `unknown`: a swim without this number was
 * logged, so a small aqua dot after the bar says "a bit more, amount unknown".
 */
function totalHtml(label: string, value: string, unit: string, total: number, part: (k: TypeKey) => number, unknown = false): string {
  const segments = total > 0
    ? TYPE_KEYS.map((k) => ({ k, v: part(k) })).filter((x) => x.v > 0)
        .map((x) => `<span style="flex: ${x.v}; background: ${keyColor(x.k)}"></span>`).join('')
    : '';
  return `
    <div class="total">
      <span class="total-label">${label}</span>
      <span class="total-number">${value}${unit ? `<span class="total-unit"> ${unit}</span>` : ''}</span>
      <span class="total-bar-row"><span class="total-bar">${segments}</span>${unknown ? `<span class="more-dot" title="Plus a swim without a ${label === 'Time' ? 'time' : 'distance'}"></span>` : ''}</span>
    </div>`;
}

function legendHtml(keys: TypeKey[]): string {
  if (!keys.length) return '';
  return `<div class="type-legend">${keys.map((k) => `<span><i style="background: ${keyColor(k)}"></i>${k === 'none' ? 'No type' : k}</span>`).join('')}</div>`;
}

function squaresHtml(weeks: DaySquare[][]): string {
  const months = weeks
    .map((w, i) => {
      const first = new Date(w[0].date + 'T12:00');
      const prev = i > 0 ? new Date(weeks[i - 1][0].date + 'T12:00') : undefined;
      return !prev || prev.getMonth() !== first.getMonth() ? `<span style="grid-column: ${i + 1}">${first.toLocaleDateString('en-GB', { month: 'short' })}</span>` : '';
    })
    .join('');
  const cols = weeks
    .map((w) => `<div class="sq-col">${w
      .map((d) => {
        const cls = `sq${d.run !== undefined ? ' is-run' : ''}${d.future ? ' is-future' : ''}${d.today ? ' is-today' : ''}`;
        const style = d.run !== undefined ? ` style="--c: ${typeColor(d.run ?? undefined)}"` : '';
        return d.runId
          ? `<button class="${cls}"${style} data-action="open-run" data-id="${d.runId}" aria-label="Run on ${d.date}"></button>`
          : `<span class="${cls}"></span>`;
      })
      .join('')}</div>`)
    .join('');
  return `<div class="squares"><div class="sq-months">${months}</div><div class="sq-grid">${cols}</div></div>`;
}

const distanceName = (m: number) => (m < 1000 ? `${m} m` : `${m / 1000} km`);

function bestsHtml(runs: Run[]): string {
  const rows = personalBests(runs)
    .map((b) => {
      const label = `<span class="best-dist">${distanceName(b.distance)}</span>`;
      if (b.seconds === undefined) return `<li><span class="best-row is-empty">${label}<span class="best-time">–</span><span class="muted small">no run this long yet</span></span></li>`;
      const pace = duration(Math.round((b.seconds / b.distance) * 1000));
      const date = new Date(b.date!).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
      return `<li><button class="best-row" data-action="open-run" data-id="${b.runId}">${label}<span class="best-time">${duration(Math.round(b.seconds))}</span><span class="muted small">${pace}/km · ${date}</span></button></li>`;
    })
    .join('');
  return `<ul class="bests">${rows}</ul>`;
}
