// The run detail page: map, stats, name/note/type, then tabs Splits / Graph / Interval.
// The map and the draggable interval handles are added by main.ts after this HTML is on the page.

import type { Run } from '../model/run';
import type { PlannedRun } from '../model/plan';
import { runDate } from '../storage/db';
import { trimEnds } from '../analysis/privacy';
import { kmSplits } from '../analysis/splits';
import { buildProfile, intervalStats, type Profile } from '../analysis/profile';
import { paceGraphSvg } from './paceGraph';
import { duration, esc, formatPlanKm, km, pace } from './format';
import { RUN_TYPES, typeColor, typeOnColor } from './colors';
import { icons } from './icons';

export interface RunPageOptions {
  editing: boolean;
  /** Privacy zone in metres. */
  zone: number;
  /** The plan for that day, if there is one. */
  plan?: PlannedRun;
  /** Which tab is shown below the stats. */
  tab?: DetailTab;
  /** The selected stretch on the Interval tab, in metres. */
  interval?: { from: number; to: number };
}

export type DetailTab = 'splits' | 'graph' | 'interval';

export function runPageHtml(run: Run, opt: RunPageOptions): string {
  const date = new Date(runDate(run));
  const dateText = date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const timeText = run.hasTime ? ' · ' + date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '';
  const title = run.name ? esc(run.name) : date.toLocaleDateString('en-GB', { weekday: 'long' }) + ' run';
  const chip = run.type
    ? `<span class="chip" style="background: ${typeColor(run.type)}; color: ${typeOnColor(run.type)}">${run.type}</span>`
    : '';

  return `
    <button class="back" data-action="back">${icons.left}Runs</button>
    <header class="run-head">
      <div><h1>${title}</h1><div class="muted">${dateText}${timeText}</div></div>
      ${chip}
    </header>
    ${mapHtml(run, opt.zone)}
    ${statsHtml(run)}
    ${opt.plan ? `<p class="plan-line">Planned <strong>${formatPlanKm(opt.plan.distance)} km${opt.plan.type ? ' ' + opt.plan.type : ''}</strong> · ran <strong>${km(run.stats.distance)} km</strong></p>` : ''}
    ${opt.editing ? editHtml(run) : noteHtml(run)}
    ${tabsHtml(run, opt)}`;
}

function tabsHtml(run: Run, opt: RunPageOptions): string {
  const tab = opt.tab ?? 'splits';
  const profile = run.hasTime ? buildProfile(run.segments) : undefined;
  if (!profile) return splitsHtml(run);
  const button = (t: DetailTab, label: string) =>
    `<button class="seg-btn${tab === t ? ' is-active' : ''}" data-action="detail-tab" data-tab-id="${t}" aria-pressed="${tab === t}">${label}</button>`;
  let body: string;
  if (tab === 'graph') body = graphHtml(profile);
  else if (tab === 'interval') body = intervalHtml(profile, opt.interval ?? defaultInterval(profile));
  else body = splitsHtml(run);
  return `
    <div class="seg" role="group" aria-label="Details">${button('splits', 'Splits')}${button('graph', 'Graph')}${button('interval', 'Interval')}</div>
    ${body}`;
}

/** The middle third of the run, as a starting selection. */
export const defaultInterval = (p: Profile) => ({ from: p.total / 3, to: (p.total * 2) / 3 });

function graphHtml(profile: Profile): string {
  return `
    <section class="card">
      <div class="row-between"><strong>Pace</strong><span class="muted small">higher is faster · km</span></div>
      ${paceGraphSvg(profile)}
    </section>`;
}

function intervalHtml(profile: Profile, sel: { from: number; to: number }): string {
  return `
    <section class="card">
      <div class="row-between"><strong>Interval</strong><span class="muted small">drag the handles</span></div>
      ${paceGraphSvg(profile, sel)}
      <div id="interval-result">${intervalResultHtml(profile, sel)}</div>
    </section>`;
}

/** The numbers below the interval graph (also redrawn live while dragging). */
export function intervalResultHtml(profile: Profile, sel: { from: number; to: number }): string {
  const s = intervalStats(profile, sel.from, sel.to);
  const tile = (value: string, unit: string) =>
    `<div class="stat"><span class="stat-value">${value}</span><span class="muted small">${unit}</span></div>`;
  return `
    <p class="muted small interval-range">From ${km(sel.from)} to ${km(sel.to)} km</p>
    <div class="stats stats-3">
      ${tile(km(s.distance), 'km')}
      ${tile(duration(s.duration), 'time')}
      ${tile(Number.isNaN(s.pace) ? '–' : pace(s.pace), 'min/km')}
    </div>`;
}

function mapHtml(run: Run, zone: number): string {
  if (trimEnds(run.segments, zone).length === 0) {
    return `<div class="map map-empty muted">Route hidden: this run is shorter than twice the privacy zone (${zone} m).</div>`;
  }
  const note = zone > 0 ? `<p class="map-note muted small">First and last ${zone} m hidden</p>` : '';
  return `<div id="run-map" class="map" aria-label="Map of the route"></div>${note}`;
}

function statsHtml(run: Run): string {
  const s = run.stats;
  const tile = (value: string, unit: string) =>
    `<div class="stat"><span class="stat-value">${value}</span><span class="muted small">${unit}</span></div>`;
  return `
    <div class="stats">
      ${tile(km(s.distance), 'km')}
      ${tile(s.duration !== undefined ? duration(s.duration) : '–', 'time')}
      ${tile(s.pace !== undefined ? pace(s.pace) : '–', 'min/km')}
      ${tile(s.elevationGain !== undefined ? String(s.elevationGain) : '–', 'm up')}
    </div>`;
}

function noteHtml(run: Run): string {
  const note = run.note ? `<p class="note">${esc(run.note).replace(/\n/g, '<br>')}</p>` : '';
  const label = run.name || run.note || run.type ? 'Edit name, type or note' : 'Add name, type or note';
  return `${note}<button class="btn btn-ghost" data-action="edit-run">${label}</button>`;
}

function editHtml(run: Run): string {
  const options = ['', ...RUN_TYPES]
    .map((t) => `<option value="${t}"${(run.type ?? '') === t ? ' selected' : ''}>${t || 'No type'}</option>`)
    .join('');
  return `
    <form class="card form" data-form="run-edit">
      <label>Name<input name="name" value="${esc(run.name ?? '')}" placeholder="e.g. Morning run" maxlength="80"></label>
      <label>Type<select name="type">${options}</select></label>
      <label>Note<textarea name="note" rows="3" maxlength="1000">${esc(run.note ?? '')}</textarea></label>
      <div class="form-buttons">
        <button class="btn btn-primary" type="submit">Save</button>
        <button class="btn btn-ghost" type="button" data-action="cancel-edit">Cancel</button>
      </div>
      <button class="btn btn-danger" type="button" data-action="delete-run">Delete this run</button>
    </form>`;
}

function splitsHtml(run: Run): string {
  if (!run.hasTime) return `<p class="card muted">Splits need times, and this file has none.</p>`;
  const splits = kmSplits(run.segments);
  if (splits.length === 0) return '';
  const fastest = Math.min(...splits.map((s) => s.pace));
  const avg = run.stats.pace ?? fastest;
  const rows = splits
    .map((s) => {
      // Bar length is proportional to speed (measured from zero), so small
      // differences in pace stay small: 5:30/km next to 5:00/km is 91%.
      const width = (fastest / s.pace) * 100;
      const label = s.distance === 1000 ? String(s.index) : (s.distance / 1000).toFixed(2);
      return `
        <div class="split">
          <span class="split-km muted">${label}</span>
          <span class="split-pace">${pace(s.pace)}</span>
          <span class="split-track"><span class="split-bar" style="width: ${width.toFixed(0)}%"></span></span>
          <span class="split-star" aria-label="${s.pace === fastest ? 'fastest' : ''}">${s.pace === fastest ? '★' : ''}</span>
        </div>`;
    })
    .join('');
  return `
    <section class="card">
      <div class="row-between"><strong>Splits</strong><span class="muted small">avg ${pace(avg)}/km</span></div>
      <div class="splits">${rows}</div>
    </section>`;
}
