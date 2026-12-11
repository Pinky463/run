import { describe, expect, it } from 'vitest';
import type { TrackPoint } from '../src/model/run';
import { buildProfile, intervalStats, timeAt, distanceAtTime, bins } from '../src/analysis/profile';
import { visibleSlice } from '../src/analysis/privacy';
import { trackDistance } from '../src/analysis/distance';
import { makeBackup, newItems, parseBackup, BackupError, backupFileName } from '../src/import/backup';
import { needsBackupReminder, settingsPageHtml } from '../src/ui/settingsPage';
import { paceGraphSvg } from '../src/ui/paceGraph';
import { runPageHtml } from '../src/ui/runPage';
import { buildRun } from '../src/import/importRuns';
import sample from './fixtures/sample-5k.gpx?raw';

// A straight line north: one point every 10 s; `speeds` (m/s) per step.
function line(speeds: number[], start = 0): TrackPoint[] {
  const pts: TrackPoint[] = [{ lat: 52, lon: 5, t: start }];
  let lat = 52;
  for (const v of speeds) {
    lat += (v * 10) / 111195; // metres → degrees latitude
    pts.push({ lat, lon: 5, t: pts[pts.length - 1].t! + 10_000 });
  }
  return pts;
}

describe('profile', () => {
  it('adds up distance and running time, without the pause between segments', () => {
    const p = buildProfile([line([3, 3, 3]), line([3, 3], 600_000)])!;
    expect(p.total).toBeCloseTo(150, 0);
    expect(p.t[p.t.length - 1]).toBe(50);
  });

  it('skips GPS jumps that would be impossibly fast', () => {
    const pts = line([3, 3, 3, 3]);
    pts.splice(2, 0, { lat: 52.01, lon: 5, t: pts[1].t! + 5000 }); // 1 km away in 5 s
    const p = buildProfile([pts])!;
    expect(p.total).toBeCloseTo(120, 0);
  });

  it('smooths pace: 4 m/s gives about 4:10/km', () => {
    const p = buildProfile([line(Array(30).fill(4))])!;
    expect(p.pace[15]).toBeCloseTo(250, 0);
  });

  it('returns nothing without times', () => {
    expect(buildProfile([[{ lat: 52, lon: 5 }, { lat: 52.001, lon: 5 }]])).toBeUndefined();
  });

  it('interval stats between two distances', () => {
    const p = buildProfile([line([...Array(10).fill(2), ...Array(10).fill(4)])])!; // 200 m slow, 400 m fast
    expect(timeAt(p, 100)).toBeCloseTo(50, 0);
    const fast = intervalStats(p, 250, 550);
    expect(fast.distance).toBeCloseTo(300, 5);
    expect(fast.pace).toBeCloseTo(250, 0);
    // Handles the wrong way round still work.
    expect(intervalStats(p, 550, 250).distance).toBeCloseTo(300, 5);
  });

  it('distance after some running time (for the route replay)', () => {
    const p = buildProfile([line([...Array(10).fill(2), ...Array(10).fill(4)])])!; // 100 s slow, 100 s fast
    expect(distanceAtTime(p, 50)).toBeCloseTo(100, 0);
    expect(distanceAtTime(p, 150)).toBeCloseTo(400, 0);
    expect(distanceAtTime(p, 0)).toBe(0);
    expect(distanceAtTime(p, 999)).toBe(p.total);
    expect(timeAt(p, distanceAtTime(p, 123))).toBeCloseTo(123, 5);
  });

  it('bins cover the whole run', () => {
    const p = buildProfile([line(Array(40).fill(3))])!;
    const b = bins(p, 10);
    expect(b).toHaveLength(10);
    expect(b.every((x) => !Number.isNaN(x.pace))).toBe(true);
  });
});

describe('interval on the map respects the privacy zone', () => {
  const route = [line(Array(100).fill(3))]; // 3 km
  it('cuts the highlight at the zone', () => {
    const part = visibleSlice(route, 0, 1000, 400);
    expect(trackDistance(part)).toBeCloseTo(600, 0);
  });
  it('shows nothing when the interval is inside the zone', () => {
    expect(visibleSlice(route, 0, 300, 400)).toEqual([]);
    expect(visibleSlice(route, 2700, 3000, 400)).toEqual([]);
  });
});

describe('backup', () => {
  const run = buildRun(sample, 'sample-5k.gpx', 0, 'r1').run;
  const plan = { id: 'p1', date: '2026-12-10', distance: 6 };

  it('round-trips runs, plans and settings', () => {
    const text = JSON.stringify(makeBackup([run], [plan], { privacyZone: 300 }));
    const { backup, skipped } = parseBackup(text);
    expect(skipped).toBe(0);
    expect(backup.runs[0]).toEqual(run);
    expect(backup.plans).toEqual([plan]);
    expect(backup.settings.privacyZone).toBe(300);
  });

  it('rejects files that are not a backup', () => {
    expect(() => parseBackup('not json')).toThrow(BackupError);
    expect(() => parseBackup('{"runs": []}')).toThrow(BackupError);
  });

  it('skips broken items instead of failing', () => {
    const text = JSON.stringify({ app: 'runlog', version: 1, runs: [run, { id: 3 }], plans: [plan, { id: 'x', date: 'soon' }], settings: {} });
    const { backup, skipped } = parseBackup(text);
    expect(backup.runs).toHaveLength(1);
    expect(backup.plans).toHaveLength(1);
    expect(skipped).toBe(2);
  });

  it('only adds what is not in the app yet', () => {
    const backup = makeBackup([run], [plan, { id: 'p2', date: '2026-12-12', distance: 10 }], {});
    const add = newItems(backup, [run], [plan]);
    expect(add.runs).toHaveLength(0);
    expect(add.plans.map((p) => p.id)).toEqual(['p2']);
  });

  it('file name has the local date', () => {
    expect(backupFileName(new Date(2026, 11, 6, 23, 30))).toBe('runlog-backup-2026-12-06.json');
  });
});

describe('backup reminder', () => {
  const day = 24 * 3600 * 1000;
  it('only when there are runs and no backup in the last 14 days', () => {
    expect(needsBackupReminder(0, undefined)).toBe(false);
    expect(needsBackupReminder(3, undefined)).toBe(true);
    expect(needsBackupReminder(3, Date.now() - 3 * day)).toBe(false);
    expect(needsBackupReminder(3, Date.now() - 20 * day)).toBe(true);
  });
  it('settings page shows the zone and last backup', () => {
    const html = settingsPageHtml({ zone: 300, runCount: 2, planCount: 1, lastBackup: Date.now() - 2 * day });
    expect(html).toContain('value="300"');
    expect(html).toContain('2 days ago');
    expect(html).toContain('2 activities · 1 planned');
  });
});

describe('run detail tabs', () => {
  const run = buildRun(sample, 'sample-5k.gpx', 0, 'r1').run;
  it('graph tab draws a pace line', () => {
    const html = runPageHtml(run, { editing: false, zone: 400, tab: 'graph' });
    expect(html).toContain('class="g-pace"');
    expect(html).not.toContain('data-handle');
  });
  it('interval tab has two handles and the numbers', () => {
    const html = runPageHtml(run, { editing: false, zone: 400, tab: 'interval', interval: { from: 1000, to: 2000 } });
    expect(html.match(/data-handle=/g)).toHaveLength(2);
    expect(html).toContain('From 1.00 to 2.00 km');
  });
  it('graph handles runs without elevation', () => {
    const p = buildProfile([line(Array(40).fill(3))])!;
    expect(paceGraphSvg(p)).not.toContain('g-ele');
  });
});

describe('Runs page list', () => {
  it('lists all runs as postcards, grouped by month', async () => {
    const { runsPageHtml } = await import('../src/ui/runsPage');
    const nov = buildRun(sample, 'a.gpx', 0, 'nov').run;
    const oct = { ...nov, id: 'oct', startTime: Date.UTC(2026, 9, 3, 8) };
    const html = runsPageHtml([nov, oct], Date.UTC(2026, 11, 6));
    expect(html).toContain('data-id="nov"');
    expect(html).toContain('data-id="oct"');
    expect(html.indexOf('November 2026')).toBeLessThan(html.indexOf('October 2026'));
  });
});

describe('maps on or off', () => {
  const run = buildRun(sample, 'sample-5k.gpx', 0, 'r1').run;

  it('Settings has a switch, on unless turned off', () => {
    expect(settingsPageHtml({ zone: 400, runCount: 0, planCount: 0 })).toContain('id="show-map" class="switch" checked');
    expect(settingsPageHtml({ zone: 400, showMap: false, runCount: 0, planCount: 0 })).toContain('id="show-map" class="switch">');
  });

  it('with maps off the run page gets a drawing area instead of a map', async () => {
    const { runPageHtml } = await import('../src/ui/runPage');
    expect(runPageHtml(run, { editing: false, zone: 400 })).toContain('class="map"');
    const off = runPageHtml(run, { editing: false, zone: 400, showMap: false });
    expect(off).toContain('class="map map-off"');
    expect(off).toContain('First and last 400 m hidden · Map off');
  });
});
