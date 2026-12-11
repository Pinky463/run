import { describe, expect, it } from 'vitest';
import type { Run, TrackPoint } from '../src/model/run';
import { bestEffort, daySquares, monthTotals, personalBests, yearTotals } from '../src/analysis/records';
import { buildProfile } from '../src/analysis/profile';
import { statsSlidesHtml } from '../src/ui/statsPage';

// A straight line north, one point every 10 s; stretches of [speed m/s, number of points].
const M_PER_DEG = 111195; // metres per degree of latitude (haversine, Earth radius 6371 km)
function track(stretches: [number, number][]): TrackPoint[] {
  const pts: TrackPoint[] = [{ lat: 52, lon: 4.9, t: 0 }];
  let d = 0;
  let t = 0;
  for (const [v, n] of stretches) {
    for (let i = 0; i < n; i++) {
      d += v * 10;
      t += 10_000;
      pts.push({ lat: 52 + d / M_PER_DEG, lon: 4.9, t });
    }
  }
  return pts;
}

function run(id: string, start: number, km: number, type?: Run['type'], seconds = km * 300, segments: TrackPoint[][] = []): Run {
  return {
    id, source: 'gpx', fileName: `${id}.gpx`, importedAt: start, startTime: start, hasTime: segments.length > 0,
    type, segments, stats: { distance: km * 1000, duration: seconds },
  } as unknown as Run;
}

describe('bestEffort', () => {
  it('finds the fastest stretch inside a run', () => {
    // 1.8 km at 3 m/s, then 1 km at 5 m/s (200 s), then 1.8 km at 3 m/s
    const p = buildProfile([track([[3, 60], [5, 20], [3, 60]])])!;
    expect(bestEffort(p, 1000)).toBeCloseTo(200, 0);
    expect(bestEffort(p, 5000)).toBeUndefined();
  });
});

describe('personalBests', () => {
  it('keeps the fastest run per distance and says which run it was', () => {
    const slow = run('slow', Date.UTC(2026, 10, 1, 8), 3, 'Easy', 1200, [track([[2.5, 120]])]); // 3 km at 2.5 m/s
    const fast = run('fast', Date.UTC(2026, 10, 2, 8), 2.4, 'Tempo', 600, [track([[4, 60]])]); // 2.4 km at 4 m/s
    const bests = personalBests([slow, fast], [400, 1000, 3000]);
    expect(bests[0]).toMatchObject({ distance: 400, runId: 'fast' });
    expect(bests[0].seconds).toBeCloseTo(100, 0);
    expect(bests[1].seconds).toBeCloseTo(250, 0);
    expect(bests[2]).toMatchObject({ runId: 'slow' });
    expect(bests[2].seconds).toBeCloseTo(1200, 0);
  });

  it('leaves distances without a long enough run empty', () => {
    expect(personalBests([], [400])[0].seconds).toBeUndefined();
  });
});

describe('yearTotals and daySquares', () => {
  const runs = [
    run('a', new Date(2026, 11, 1, 9).getTime(), 5, 'Easy', 1800),
    run('b', new Date(2026, 11, 3, 9).getTime(), 10, 'Long', 3600),
    run('c', new Date(2025, 11, 3, 9).getTime(), 8, undefined, 2400),
  ];

  it('adds up distance and time per type for one year', () => {
    const t = yearTotals(runs, 2026);
    expect(t).toMatchObject({ count: 2, distance: 15000, seconds: 5400 });
    expect(t.byType.Long).toEqual({ distance: 10000, seconds: 3600 });
    expect(t.byType.none).toBeUndefined();
  });

  it('makes weeks of 7 days, Monday first, with run days marked', () => {
    const weeks = daySquares(runs, new Date(2026, 11, 3, 20).getTime(), 2);
    expect(weeks).toHaveLength(2);
    expect(weeks[1][0].date).toBe('2026-11-30');
    expect(weeks[1][1]).toMatchObject({ date: '2026-12-01', run: 'Easy', runId: 'a' });
    expect(weeks[1][3]).toMatchObject({ today: true, run: 'Long' });
    expect(weeks[1][4].future).toBe(true);
  });

  it('adds up each month of the year per type', () => {
    const months = monthTotals(runs, 2026, 'distance');
    expect(months[11]).toEqual({ byType: { Easy: 5, Long: 10 }, total: 15, unknown: false });
    expect(months[0].total).toBe(0);
    expect(monthTotals(runs, 2026, 'time')[11].total).toBe(1.5);
  });

  it('renders the stats slides as small charts', () => {
    const now = new Date(2026, 11, 3, 20).getTime();
    const [year, weeks, bests] = statsSlidesHtml(runs, now, 'distance');
    expect(year).toContain('2026 · <strong class="slide-total">15 km</strong>');
    expect(year.match(/class="stack-col/g)).toHaveLength(12); // a column per month
    expect(statsSlidesHtml(runs, now, 'time')[0]).toContain('1:30 h');
    expect(weeks).toContain('<strong class="slide-total">2</strong> active days');
    expect(bests).toContain('400 m');
    expect(bests).toContain('best-empty'); // runs without times: no bests yet
  });
});
