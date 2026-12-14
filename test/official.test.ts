import { describe, expect, it } from 'vitest';
import { applyOfficial, gpsStats } from '../src/analysis/stats';
import { findDuplicate, runFromTrack } from '../src/import/importRuns';
import { parseDuration } from '../src/ui/format';
import { runPageHtml } from '../src/ui/runPage';

// A straight line north, ~100 m per step, 30 s per step: ~2 km in 10 min.
const line = Array.from({ length: 21 }, (_, i) => ({ lat: 52.358 + i * 0.0009, lon: 4.868, t: Date.UTC(2026, 11, 1, 8) + i * 30_000 }));
const gpsRun = () =>
  runFromTrack({ segments: [line], hasTime: true, startTime: line[0].t, warnings: [] }, 'gpx', 'run.gpx', 0, 'r1').run;

describe('parseDuration', () => {
  it('reads min:sec, h:min:sec and plain minutes', () => {
    expect(parseDuration('49:12')).toBe(49 * 60 + 12);
    expect(parseDuration('1:02:03')).toBe(3723);
    expect(parseDuration('45')).toBe(2700);
    expect(parseDuration(' 1.45.30 ')).toBe(6330);
  });
  it('refuses nonsense', () => {
    expect(parseDuration('abc')).toBeUndefined();
    expect(parseDuration('10:75')).toBeUndefined();
    expect(parseDuration('0:00')).toBeUndefined();
  });
});

describe('applyOfficial', () => {
  it('uses the full distance when the GPS missed part of the run', () => {
    const run = applyOfficial(gpsRun(), { distance: 5000 });
    expect(run.stats.distance).toBe(5000);
    expect(run.stats.duration).toBe(600);
    expect(run.stats.pace).toBe(120); // 600 s / 5 km
    expect(gpsStats(run).distance).toBeCloseTo(2001.5, 0);
  });

  it('uses an official race time', () => {
    const run = applyOfficial(gpsRun(), { distance: 2000, duration: 590 });
    expect(run.official).toEqual({ distance: 2000, duration: 590 });
    expect(run.stats.pace).toBe(295);
  });

  it('goes back to the GPS when the fields are emptied', () => {
    const run = applyOfficial(applyOfficial(gpsRun(), { distance: 5000 }), {});
    expect(run.official).toBeUndefined();
    expect(run.stats).toEqual(gpsRun().stats);
  });

  it('still recognises the same file as a duplicate', () => {
    const corrected = applyOfficial(gpsRun(), { distance: 5000 });
    expect(findDuplicate(gpsRun(), [corrected])).toBe(corrected);
  });
});

describe('run page with official numbers', () => {
  it('shows the official numbers, what the GPS measured, and the partial splits', () => {
    const run = applyOfficial(gpsRun(), { distance: 5000, duration: 1500 });
    const html = runPageHtml(run, { editing: false, zone: 0 });
    expect(html).toContain('5.00');
    expect(html).toContain('Official distance and time · GPS measured 2.00 km in 10:00');
    expect(html).toContain('Splits cover the 2.00 km the GPS recorded.');
  });

  it('has the official fields in the edit form, with the GPS numbers as placeholders', () => {
    const html = runPageHtml(gpsRun(), { editing: true, zone: 0 });
    expect(html).toContain('name="officialKm"');
    expect(html).toContain('placeholder="2.00"');
    expect(html).toContain('placeholder="10:00"');
    expect(html).not.toContain('official-note');
  });
});

describe('personal bests from official numbers', () => {
  it('counts an official time for every record distance up to the official distance', async () => {
    const { personalBests } = await import('../src/analysis/records');
    // GPS covered ~2 km in 10 min; the user says it was 10 km in 50 min.
    const run = applyOfficial(gpsRun(), { distance: 10000, duration: 3000 });
    const bests = personalBests([run], [1000, 5000, 10000, 15000]);
    expect(bests[0].seconds).toBeCloseTo(300, 0); // 1 km: the GPS stretch (5:00) is faster than 50 min
    expect(bests[1].seconds).toBe(3000); // 5 km: ran within 50 min, nothing better known
    expect(bests[2].seconds).toBe(3000); // 10 km: exactly the official run
    expect(bests[3].seconds).toBeUndefined(); // 15 km: longer than the run, unknown
  });

  it('does not use an official distance without an official time (the GPS time may be short)', async () => {
    const { personalBests } = await import('../src/analysis/records');
    const run = applyOfficial(gpsRun(), { distance: 10000 });
    expect(personalBests([run], [5000])[0].seconds).toBeUndefined();
  });
});
