// Settings: privacy zone, maps on/off, backup, and how the browser storage is doing.

import { icons } from './icons';

export interface SettingsInfo {
  zone: number;
  /** Whether run pages show a map (downloads map images from OpenStreetMap). */
  showMap?: boolean;
  /** Whether the new drawings (twinkles, "Run added!" sheet) are shown. Off by default. */
  drawings?: boolean;
  /** Whether the Plan page shows the plans as a trail map. On by default. */
  planTrail?: boolean;
  runCount: number;
  planCount: number;
  /** When the last backup was exported (ms), if ever. */
  lastBackup?: number;
  /** Whether the browser promised to keep our data (navigator.storage.persisted). */
  persisted?: boolean;
  /** Bytes used, if the browser tells us. */
  usage?: number;
}

export function settingsPageHtml(info: SettingsInfo, now = Date.now()): string {
  const backupText = info.lastBackup
    ? `Last backup: ${daysAgo(info.lastBackup, now)}`
    : 'You have not made a backup yet.';
  const persisted =
    info.persisted === undefined
      ? 'Unknown'
      : info.persisted
        ? 'Kept: the browser won’t clear it on its own'
        : 'Not guaranteed: the browser may clear it when space runs low. Adding the app to your home screen helps.';
  return `
    <button class="back" data-action="close-settings">${icons.left}Back</button>
    <h1>Settings</h1>

    <section class="card form">
      <strong>Privacy zone</strong>
      <p class="muted small">Hides the first and last part of every run on the map, so it doesn’t show where you start and finish. Stats still use the whole run.</p>
      <label class="zone-label"><span>Hide the first and last <output id="zone-out">${info.zone} m</output></span>
        <input type="range" id="zone" name="zone" min="0" max="1000" step="50" value="${info.zone}">
      </label>
    </section>

    <section class="card form">
      <label class="toggle-row"><span><strong>Show maps</strong>
        <span class="muted small">Loads map images from OpenStreetMap, the only thing the app downloads. When off, nothing is downloaded and the route is drawn on its own, without streets.</span></span>
        <input type="checkbox" id="show-map" class="switch"${info.showMap ?? true ? ' checked' : ''}>
      </label>
    </section>

    <section class="card form">
      <label class="toggle-row"><span><strong>Plan as a trail</strong>
        <span class="muted small">Shows your planned activities along a winding path, with a lane per week. Turn off for a plain list.</span></span>
        <input type="checkbox" id="plan-trail" class="switch"${info.planTrail ?? true ? ' checked' : ''}>
      </label>
    </section>

    <section class="card form">
      <label class="toggle-row"><span><strong>New drawings (preview)</strong>
        <span class="muted small">Try the new look: twinkles on today’s card when your run is done, and a “Run added!” moment after importing. Turn off to go back.</span></span>
        <input type="checkbox" id="drawings" class="switch"${info.drawings ? ' checked' : ''}>
      </label>
    </section>

    <section class="card form">
      <strong>Backup</strong>
      <p class="muted small">Your activities only live in this browser. Save a backup file now and then (for example in iCloud Drive) so you don’t lose them.</p>
      <p class="small">${backupText}</p>
      <button class="btn btn-primary" data-action="export-backup">Export backup</button>
      <button class="btn btn-ghost" data-action="import-backup">Import backup</button>
    </section>

    <section class="card form">
      <strong>Storage</strong>
      <p class="small">${info.runCount} activit${info.runCount === 1 ? 'y' : 'ies'} · ${info.planCount} planned${info.usage !== undefined ? ` · ${(info.usage / 1e6).toFixed(1)} MB used` : ''}</p>
      <p class="muted small">${persisted}</p>
    </section>

    <p class="muted small center">Runlog ${__APP_VERSION__} · no accounts, no tracking. Map tiles © OpenStreetMap.</p>`;
}

/** Whether Today should nudge you to make a backup. */
export function needsBackupReminder(runCount: number, lastBackup: number | undefined, now = Date.now(), days = 14): boolean {
  if (runCount === 0) return false;
  return lastBackup === undefined || now - lastBackup > days * 24 * 3600 * 1000;
}

export function daysAgo(ms: number, now = Date.now()): string {
  const days = Math.floor((now - ms) / (24 * 3600 * 1000));
  return days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
}
