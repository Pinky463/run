import { describe, expect, it } from 'vitest';
import { trimEnds } from '../src/analysis/privacy';
import { kmSplits } from '../src/analysis/splits';
import { trackDistance } from '../src/analysis/distance';

// A straight line north: 0.0009° latitude ≈ 100.075 m.
const STEP_DEG = 0.0009;
const STEP_M = 100.075;
const line = (n: number, secondsPerStep = 30, startLat = 52.358, startT = 0) =>
  Array.from({ length: n }, (_, i) => ({ lat: startLat + i * STEP_DEG, lon: 4.868, t: startT + i * secondsPerStep * 1000 }));

describe('trimEnds (privacy zone)', () => {
  it('removes exactly the first and last part', () => {
    const route = [line(21)]; // 20 steps ≈ 2001.5 m
    const trimmed = trimEnds(route, 400);
    expect(trackDistance(trimmed)).toBeCloseTo(20 * STEP_M - 800, 0);
    // The visible route starts 400 m north of the real start.
    expect(trimmed[0][0].lat).toBeCloseTo(52.358 + (400 / STEP_M) * STEP_DEG, 6);
  });

  it('shows nothing when the run is shorter than both zones together', () => {
    expect(trimEnds([line(8)], 400)).toEqual([]); // 700 m
  });

  it('leaves the route alone with a zone of 0', () => {
    const route = [line(5)];
    expect(trimEnds(route, 0)).toBe(route);
  });

  it('keeps segments apart', () => {
    const route = [line(11), line(11, 30, 52.5)]; // two pieces of ~1 km
    const trimmed = trimEnds(route, 300);
    expect(trimmed).toHaveLength(2);
    expect(trackDistance(trimmed)).toBeCloseTo(20 * STEP_M - 600, 0);
  });
});

describe('kmSplits', () => {
  it('times each km, plus a shorter last piece', () => {
    // 25 steps of ~100 m, 30 s each → about 5:00 per km, 2.5 km in total.
    const splits = kmSplits([line(26)]);
    expect(splits.map((s) => s.index)).toEqual([1, 2, 3]);
    expect(splits[0].distance).toBe(1000);
    expect(splits[0].pace).toBeCloseTo(300 / 1.00075, 0);
    expect(splits[2].distance).toBeCloseTo(25 * STEP_M - 2000, 0);
  });

  it('does not count a pause between segments', () => {
    // Same as above but with a 10-minute pause halfway: splits stay the same.
    const first = line(13); // ends 1.2 km north
    const second = line(14, 30, 52.358 + 12 * STEP_DEG, 12 * 30_000 + 600_000); // same place, 10 min later
    const withPause = kmSplits([first, second]);
    const without = kmSplits([line(26)]);
    expect(withPause.map((s) => Math.round(s.duration))).toEqual(without.map((s) => Math.round(s.duration)));
  });

  it('is empty without times', () => {
    expect(kmSplits([[{ lat: 52, lon: 4 }, { lat: 52.01, lon: 4 }]])).toEqual([]);
  });

  it('leaves out a tiny last piece', () => {
    // 10 steps = 1000.75 m → one split; the extra 0.75 m is not a split.
    expect(kmSplits([line(11)])).toHaveLength(1);
  });
});

describe('run detail page', async () => {
  const { runPageHtml } = await import('../src/ui/runPage');
  const { buildRun } = await import('../src/import/importRuns');
  const gpx = `<gpx><trk><name>&lt;b&gt;Long&lt;/b&gt; one</name><trkseg>${line(26)
    .map((p) => `<trkpt lat="${p.lat}" lon="${p.lon}"><time>${new Date(p.t).toISOString()}</time></trkpt>`)
    .join('')}</trkseg></trk></gpx>`;
  const run = buildRun(gpx, 'x.gpx').run;

  it('shows the map, escaped name and splits', () => {
    const html = runPageHtml(run, { editing: false, zone: 400 });
    expect(html).toContain('&lt;b&gt;Long&lt;/b&gt; one');
    expect(html).toContain('id="run-map"');
    expect(html.match(/class="split[ "]/g)).toHaveLength(3);
  });

  it('hides the whole route when the zone is too large', () => {
    const html = runPageHtml(run, { editing: false, zone: 2000 });
    expect(html).not.toContain('id="run-map"');
    expect(html).toContain('Route hidden');
  });

  it('shows the edit form with the current values', () => {
    const html = runPageHtml({ ...run, type: 'Tempo', note: 'Windy "dike"' }, { editing: true, zone: 400 });
    expect(html).toContain('<option value="Tempo" selected>');
    expect(html).toContain('Windy &quot;dike&quot;');
  });
});
