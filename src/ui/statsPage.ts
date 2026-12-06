// The Stats page (opened from Runs): totals this year, the last 18 weeks as
// squares, and personal bests.

import type { Run } from '../model/run';
import { daySquares, personalBests, yearTotals, type TypeKey } from '../analysis/records';
import { RUN_TYPES, typeColor } from './colors';
import { duration, km } from './format';
import { icons } from './icons';

const TYPE_KEYS: TypeKey[] = [...RUN_TYPES, 'none'];
const keyColor = (k: TypeKey) => typeColor(k === 'none' ? undefined : k);

export function statsPageHtml(runs: Run[], now = Date.now()): string {
  const year = new Date(now).getFullYear();
  const totals = yearTotals(runs, year);
  return `
    <button class="back" data-action="close-stats">${icons.left}Back</button>
    <h1>Stats</h1>

    <section class="stats-section">
      <div class="row-between list-head"><strong>${year}</strong><span class="muted small">${totals.count} run${totals.count === 1 ? '' : 's'}</span></div>
      ${totalHtml(km(totals.distance), 'km', totals.distance, (k) => totals.byType[k]?.distance ?? 0)}
      ${totalHtml(hoursText(totals.seconds), '', totals.seconds, (k) => totals.byType[k]?.seconds ?? 0)}
      ${legendHtml(TYPE_KEYS.filter((k) => totals.byType[k]))}
    </section>

    <section class="stats-section">
      <div class="row-between list-head"><strong>Last 18 weeks</strong><span class="muted small">a square per day</span></div>
      ${squaresHtml(runs, now)}
    </section>

    <section class="stats-section">
      <div class="row-between list-head"><strong>Personal bests</strong><span class="muted small">fastest stretch in any run</span></div>
      ${bestsHtml(runs)}
    </section>`;
}

/** "58 h 12 min" */
function hoursText(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.round((seconds % 3600) / 60);
  return h ? `${h} h ${m} min` : `${m} min`;
}

/** A big number with a bar under it, split by run type. */
function totalHtml(value: string, unit: string, total: number, part: (k: TypeKey) => number): string {
  const segments = total > 0
    ? TYPE_KEYS.map((k) => ({ k, v: part(k) })).filter((x) => x.v > 0)
        .map((x) => `<span style="flex: ${x.v}; background: ${keyColor(x.k)}"></span>`).join('')
    : '';
  return `
    <div class="total">
      <span class="total-number">${value}${unit ? `<span class="total-unit"> ${unit}</span>` : ''}</span>
      <span class="total-bar">${segments}</span>
    </div>`;
}

function legendHtml(keys: TypeKey[]): string {
  if (!keys.length) return '';
  return `<div class="type-legend">${keys.map((k) => `<span><i style="background: ${keyColor(k)}"></i>${k === 'none' ? 'No type' : k}</span>`).join('')}</div>`;
}

function squaresHtml(runs: Run[], now: number): string {
  const weeks = daySquares(runs, now, 18);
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
      if (b.seconds === undefined) return `<li><span class="best-row">${label}<span class="best-time muted">–</span><span class="muted small">no run this long yet</span></span></li>`;
      const pace = duration(Math.round((b.seconds / b.distance) * 1000));
      const date = new Date(b.date!).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
      return `<li><button class="best-row" data-action="open-run" data-id="${b.runId}">${label}<span class="best-time">${duration(Math.round(b.seconds))}</span><span class="muted small">${pace}/km · ${date}</span></button></li>`;
    })
    .join('');
  return `<ul class="bests">${rows}</ul>`;
}
