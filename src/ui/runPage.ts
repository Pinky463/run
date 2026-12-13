// The run detail page: map, stats, name/note/type, then tabs Splits / Graph / Interval.
// The map and the draggable interval handles are added by main.ts after this HTML is on the page.

import type { Lap, Run } from '../model/run';
import type { PlannedRun } from '../model/plan';
import { runDate } from '../storage/db';
import { trimEnds } from '../analysis/privacy';
import { kmSplits } from '../analysis/splits';
import { buildProfile, intervalStats, type Profile } from '../analysis/profile';
import { paceGraphSvg } from './paceGraph';
import { gpsStats } from '../analysis/stats';
import { duration, esc, km, pace, planAmountText } from './format';
import { RUN_TYPES, typeColor, typeOnColor } from './colors';
import { icons } from './icons';

export interface RunPageOptions {
  editing: boolean;
  /** Privacy zone in metres. */
  zone: number;
  /** False when maps are turned off: the route is drawn without a map (no downloads). */
  showMap?: boolean;
  /** The plan for that day, if there is one. */
  plan?: PlannedRun;
  /** Which tab is shown below the stats. */
  tab?: DetailTab;
  /** The selected stretch on the Interval tab, in metres. */
  interval?: { from: number; to: number };
}

export type DetailTab = 'splits' | 'laps' | 'graph' | 'interval';

export function runPageHtml(run: Run, opt: RunPageOptions): string {
  const date = new Date(runDate(run));
  const dateText = date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const timeText = run.hasTime ? ' · ' + date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '';
  const title = run.name ? esc(run.name) : date.toLocaleDateString('en-GB', { weekday: 'long' }) + ' run';
  const chip = run.type
    ? `<span class="chip" style="background: ${typeColor(run.type)}; color: ${typeOnColor(run.type)}">${run.type}</span>`
    : '';

  return `
    <button class="back" data-action="back">${icons.left}Done</button>
    <header class="run-head">
      <div><h1>${title}</h1><div class="muted">${dateText}${timeText}</div></div>
      ${chip}
    </header>
    ${mapHtml(run, opt.zone, opt.showMap ?? true)}
    ${statsHtml(run)}
    ${opt.plan ? `<p class="plan-line">Planned <strong>${planAmountText(opt.plan)}${opt.plan.type ? ' ' + opt.plan.type : ''}</strong> · ran <strong>${km(run.stats.distance)} km</strong></p>` : ''}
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
  const hasLaps = (run.laps?.length ?? 0) > 1;
  if (tab === 'laps' && hasLaps) body = lapsHtml(run);
  else if (tab === 'graph') body = graphHtml(profile);
  else if (tab === 'interval') body = intervalHtml(profile, opt.interval ?? defaultInterval(profile));
  else body = splitsHtml(run);
  return `
    <div class="seg" role="group" aria-label="Details">${button('splits', 'Splits')}${hasLaps ? button('laps', 'Laps') : ''}${button('graph', 'Graph')}${button('interval', 'Interval')}</div>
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

function mapHtml(run: Run, zone: number, showMap: boolean): string {
  if (trimEnds(run.segments, zone).length === 0) {
    return `<div class="map map-empty muted">Route hidden: this run is shorter than twice the privacy zone (${zone} m).</div>`;
  }
  const notes = [zone > 0 ? `First and last ${zone} m hidden` : '', showMap ? '' : 'Map off'].filter(Boolean).join(' · ');
  const note = notes ? `<p class="map-note muted small">${notes}</p>` : '';
  return `
    <div class="map-wrap">
      <div id="run-map" class="map${showMap ? '' : ' map-off'}" aria-label="${showMap ? 'Map of the route' : 'Drawing of the route'}"></div>
      <span class="map-clock" hidden></span>
      <button class="map-play" data-replay aria-label="Play the run"></button>
    </div>${note}`;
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
    </div>${officialNoteHtml(run)}`;
}

/** Under the stats when official numbers are set: what the GPS measured itself. */
function officialNoteHtml(run: Run): string {
  if (!run.official) return '';
  const gps = gpsStats(run);
  const what = [run.official.distance ? 'distance' : '', run.official.duration ? 'time' : ''].filter(Boolean).join(' and ');
  const measured = [`${km(gps.distance)} km`, gps.duration !== undefined ? duration(gps.duration) : ''].filter(Boolean).join(' in ');
  return `<p class="official-note muted small">Official ${what} · GPS measured ${measured}</p>`;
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
      ${officialFieldsHtml(run)}
      <div class="form-buttons">
        <button class="btn btn-primary" type="submit">Save</button>
        <button class="btn btn-ghost" type="button" data-action="cancel-edit">Cancel</button>
      </div>
      <button class="btn btn-danger" type="button" data-action="delete-run">Delete this run</button>
    </form>`;
}

/**
 * Official distance and time: for when the GPS missed part of the run (the watch knows the
 * full distance), or for an official race time. Empty = use the GPS. The placeholders show
 * the GPS numbers.
 */
function officialFieldsHtml(run: Run): string {
  const gps = gpsStats(run);
  const o = run.official ?? {};
  return `
      <div class="official-fields">
        <strong>Official numbers</strong>
        <p class="muted small">Leave empty to use the GPS. Fill in when the GPS missed part of the run, or for an official race time.</p>
        <div class="official-row">
          <label>Distance (km)<input name="officialKm" inputmode="decimal" autocomplete="off" value="${o.distance ? km(o.distance) : ''}" placeholder="${km(gps.distance)}"></label>
          <label>Time<input name="officialTime" inputmode="numeric" autocomplete="off" value="${o.duration ? duration(o.duration) : ''}" placeholder="${gps.duration !== undefined ? duration(gps.duration) : 'h:mm:ss'}"></label>
        </div>
      </div>`;
}

const LAP_KIND: Record<string, string> = {
  warmup: 'Warm-up',
  cooldown: 'Cool-down',
  rest: 'Rest',
  recovery: 'Recovery',
  active: 'Run',
  interval: 'Rep',
};
/** Laps where you were meant to run hard (or just run, in an unstructured run). */
const isWork = (l: Lap) => !l.intensity || l.intensity === 'active' || l.intensity === 'interval';

/** "400 m" / "1.20 km" */
const lapDistance = (m: number) => (m < 1000 ? `${Math.round(m)} m` : `${km(m)} km`);

/**
 * The laps from the watch. Work laps (reps) get a bar in the run's colour, the
 * rest (warm-up, recovery, cool-down) a quiet grey one. Bar length ∝ speed,
 * like the km splits.
 */
function lapsHtml(run: Run): string {
  const laps = run.laps ?? [];
  const lapPace = (l: Lap) => (l.distance && l.duration && l.distance > 0 ? (l.duration / l.distance) * 1000 : undefined);
  const paces = laps.map(lapPace).filter((p): p is number => p !== undefined && Number.isFinite(p));
  const fastest = Math.min(...paces);
  const structured = laps.some((l) => !isWork(l));
  const reps = structured ? laps.filter((l) => isWork(l) && lapPace(l) !== undefined) : [];
  const repDist = reps.reduce((s, l) => s + l.distance!, 0);
  const repTime = reps.reduce((s, l) => s + l.duration!, 0);
  const summary = reps.length
    ? `${reps.length} ${reps.length === 1 ? 'rep' : 'reps'} · avg ${pace((repTime / repDist) * 1000)}/km`
    : `${laps.length} laps`;
  let rep = 0;
  const rows = laps
    .map((l, i) => {
      const work = isWork(l);
      if (work && structured) rep++;
      const kind = l.name ?? (structured && work ? `Rep ${rep}` : LAP_KIND[l.intensity ?? ''] ?? `Lap ${i + 1}`);
      const p = lapPace(l);
      const facts = [l.distance !== undefined ? lapDistance(l.distance) : '', l.duration !== undefined ? duration(l.duration) : '', l.avgHr ? `♥ ${l.avgHr}` : '']
        .filter(Boolean)
        .join(' · ');
      const width = p ? (fastest / p) * 100 : 0;
      return `
        <div class="lap${work ? ' is-work' : ' is-easy'}">
          <div class="lap-top"><span class="lap-kind">${esc(kind)}</span><span class="muted small">${facts}</span></div>
          <div class="split">
            <span class="split-pace">${p ? pace(p) : '–'}</span>
            <span class="split-track"><span class="split-bar lap-bar" style="width: ${width.toFixed(0)}%"></span></span>
          </div>
        </div>`;
    })
    .join('');
  return `
    <section class="card" style="--c: ${typeColor(run.type ?? 'Intervals')}">
      <div class="row-between"><strong>Laps</strong><span class="muted small">${summary}</span></div>
      <div class="laps">${rows}</div>
    </section>`;
}

function splitsHtml(run: Run): string {
  if (!run.hasTime) return `<p class="card muted">Splits need times, and this file has none.</p>`;
  const splits = kmSplits(run.segments);
  if (splits.length === 0) return '';
  const fastest = Math.min(...splits.map((s) => s.pace));
  // The average of the splits themselves (the GPS part), not the official pace.
  const avg = gpsStats(run).pace ?? fastest;
  const partial = run.official?.distance ? `<p class="muted small">Splits cover the ${km(gpsStats(run).distance)} km the GPS recorded.</p>` : '';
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
      ${partial}
      <div class="splits">${rows}</div>
    </section>`;
}
