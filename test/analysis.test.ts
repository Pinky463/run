import { describe, expect, it } from 'vitest';
import { computeStats, elevationGain } from '../src/analysis/stats';
import { dayKey, monthGrid, startOfWeek, weekDays, weeklyKm } from '../src/analysis/weeks';
import { routeThumb } from '../src/ui/routeThumb';
import { duration, esc, km, pace } from '../src/ui/format';

const pt = (lat: number, t?: number, ele?: number) => ({ lat, lon: 4.868, t, ele });

describe('computeStats', () => {
  it('excludes the pause between segments from the duration', () => {
    const segs = [
      [pt(52.358, 0), pt(52.3589, 30_000)],
      [pt(52.3598, 300_000), pt(52.3607, 330_000)],
    ];
    const s = computeStats(segs, true);
    expect(s.duration).toBe(60);
    expect(s.distance).toBeCloseTo(200.15, 1);
    expect(s.pace).toBeCloseTo(60 / 0.20015, 0);
  });

  it('has no duration or pace without times', () => {
    const s = computeStats([[pt(52.358), pt(52.3589)]], false);
    expect(s.duration).toBeUndefined();
    expect(s.pace).toBeUndefined();
  });
});

describe('elevationGain', () => {
  it('ignores small GPS wobbles but counts real climbs', () => {
    const eles = [10, 11, 10, 11, 10, 15, 14, 20];
    expect(elevationGain([eles.map((e) => pt(52, undefined, e))])).toBe(10);
  });

  it('is undefined when there is no elevation at all', () => {
    expect(elevationGain([[pt(52), pt(52.001)]])).toBeUndefined();
  });
});

describe('week and calendar helpers', () => {
  it('finds Monday of the week', () => {
    expect(dayKey(startOfWeek(new Date(2026, 11, 6)))).toBe('2026-11-30'); // Sunday 6 Dec → Monday 30 Nov
    expect(dayKey(startOfWeek(new Date(2026, 10, 30)))).toBe('2026-11-30'); // a Monday stays itself
  });

  it('builds whole weeks for a month', () => {
    const dec = monthGrid(2026, 11);
    expect(dec).toHaveLength(35);
    expect(dayKey(dec[0])).toBe('2026-11-30');
    expect(dayKey(dec[34])).toBe('2027-01-03');
  });

  it('lists the 7 days of a week', () => {
    expect(weekDays(new Date(2026, 11, 3)).map((d) => d.getDate())).toEqual([30, 1, 2, 3, 4, 5, 6]);
  });

  it('adds up km per week, oldest week first', () => {
    const now = new Date(2026, 11, 6, 12).getTime();
    const runs = [
      { date: new Date(2026, 11, 5, 8).getTime(), distance: 8420 },
      { date: new Date(2026, 11, 2, 18).getTime(), distance: 5010 },
      { date: new Date(2026, 10, 29, 9).getTime(), distance: 12300 },
      { date: new Date(2026, 0, 1).getTime(), distance: 99000 }, // too long ago
    ];
    const weeks = weeklyKm(runs, now, 3);
    expect(weeks.map((w) => dayKey(w.start))).toEqual(['2026-11-16', '2026-11-23', '2026-11-30']);
    expect(weeks.map((w) => Math.round(w.km * 100) / 100)).toEqual([0, 12.3, 13.43]);
  });
});

describe('routeThumb', () => {
  it('fits the route inside the box', () => {
    const d = routeThumb([[pt(52.358), pt(52.3625)]], 40, 5);
    const numbers = d.match(/[\d.]+/g)!.map(Number);
    expect(Math.min(...numbers)).toBeGreaterThanOrEqual(5);
    expect(Math.max(...numbers)).toBeLessThanOrEqual(35);
    expect(d.startsWith('M')).toBe(true);
  });

  it('is empty for fewer than 2 points', () => {
    expect(routeThumb([[pt(52)]])).toBe('');
  });
});

describe('format', () => {
  it('formats numbers the way the app shows them', () => {
    expect(km(8423)).toBe('8.42');
    expect(duration(2770)).toBe('46:10');
    expect(duration(4202)).toBe('1:10:02');
    expect(pace(329)).toBe('5:29');
  });

  it('escapes HTML in names from files', () => {
    expect(esc('<img src=x onerror=alert(1)> & "x"')).toBe('&lt;img src=x onerror=alert(1)&gt; &amp; &quot;x&quot;');
  });
});

describe('standing still without pressing pause', () => {
  it('counts the standing time in duration and splits', async () => {
    const { computeStats } = await import('../src/analysis/stats');
    const { kmSplits } = await import('../src/analysis/splits');
    // 1 km north in 300 s, then 120 s standing still at the same spot, all in one segment.
    const seg = [
      { lat: 52, lon: 5, t: 0 },
      { lat: 52 + 1000 / 111195, lon: 5, t: 300_000 },
      { lat: 52 + 1000 / 111195, lon: 5, t: 360_000 },
      { lat: 52 + 1000 / 111195, lon: 5, t: 420_000 },
      { lat: 52 + 1100 / 111195, lon: 5, t: 450_000 },
    ];
    expect(computeStats([seg], true).duration).toBe(450);
    expect(kmSplits([seg])[0].duration).toBeCloseTo(300, 0);
  });
});
