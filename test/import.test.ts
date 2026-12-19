import { describe, expect, it } from 'vitest';
import type { Run } from '../src/model/run';
import { buildRun, findDuplicate, importFiles, type RunSink } from '../src/import/importRuns';
import outrun2 from './fixtures/outrun-2x.gpx?raw';
import outrun1 from './fixtures/outrun-1x.gpx?raw';
import routeGpx10 from './fixtures/route-gpx10.gpx?raw';

/** A pretend storage that keeps runs in memory. */
function memorySink(initial: Run[] = []): RunSink & { runs: Run[] } {
  const runs = [...initial];
  return {
    runs,
    allRuns: async () => [...runs],
    addRun: async (r) => {
      runs.push(r);
    },
  };
}

const file = (name: string, text: string) => ({ name, text: async () => text });

describe('buildRun', () => {
  it('builds a run with stats from a GPX file', () => {
    const { run } = buildRun(outrun2, 'run.gpx', 1000, 'id-1');
    expect(run).toMatchObject({ id: 'id-1', fileName: 'run.gpx', importedAt: 1000, name: 'Run & coffee <3', hasTime: true });
    expect(run.startTime).toBe(Date.UTC(2026, 10, 20, 8, 15));
    expect(run.stats.distance).toBeCloseTo(500.4, 0);
    expect(run.stats.duration).toBe(150);
  });
});

describe('findDuplicate', () => {
  const a = buildRun(outrun2, 'a.gpx').run;

  it('finds the same run imported again', () => {
    const again = buildRun(outrun2, 'a-copy.gpx').run;
    expect(findDuplicate(again, [a])?.id).toBe(a.id);
  });

  it('does not match a different run', () => {
    const other = buildRun(outrun1, 'b.gpx').run;
    expect(findDuplicate(other, [a])).toBeUndefined();
  });

  it('matches routes without times by start point and distance', () => {
    const r1 = buildRun(routeGpx10, 'r1.gpx').run;
    const r2 = buildRun(routeGpx10, 'r2.gpx').run;
    expect(findDuplicate(r2, [r1])?.id).toBe(r1.id);
    expect(findDuplicate(r2, [a])).toBeUndefined();
  });
});

describe('importFiles', () => {
  it('imports good files, skips duplicates and reports bad files', async () => {
    const sink = memorySink();
    const summary = await importFiles(
      [file('a.gpx', outrun2), file('b.gpx', outrun1), file('a-again.gpx', outrun2), file('photo.jpg', 'not gpx')],
      sink,
    );
    expect(summary.imported.map((r) => r.fileName)).toEqual(['a.gpx', 'b.gpx']);
    expect(summary.duplicates).toEqual(['a-again.gpx']);
    expect(summary.failed).toEqual([{ file: 'photo.jpg', reason: 'This does not look like a GPX or FIT file.' }]);
    expect(sink.runs).toHaveLength(2);
  });

  it('skips a run that was imported earlier', async () => {
    const sink = memorySink([buildRun(outrun2, 'earlier.gpx').run]);
    const summary = await importFiles([file('a.gpx', outrun2)], sink);
    expect(summary.imported).toHaveLength(0);
    expect(summary.duplicates).toEqual(['a.gpx']);
  });
});

describe('Runs page', () => {
  it('renders runs, the calendar and the chart without crashing, with names escaped', async () => {
    const { runsPageHtml } = await import('../src/ui/runsPage');
    const run = buildRun(outrun2, 'a.gpx').run;
    const html = runsPageHtml([run], Date.UTC(2026, 10, 24));
    expect(html).toContain('Run &amp; coffee &lt;3');
    expect(html).not.toContain('Run & coffee <3');
    expect(html).toContain('November 2026');
    // a postcard: date as postmark, km, pace and time; one block in the distance chart
    expect(html).toContain('<span class="postmark">Fri 20 Nov</span>');
    expect(html).toContain('<strong>0.50</strong> km');
    // a named run (2026-12-10): the name is the title, km and pace under it
    expect(html).toContain('<span class="postcard-name">Run &amp; coffee &lt;3</span>');
    expect(html).toContain('<strong>0.50</strong> km · 5:00/km');
    expect(html.match(/class="stack-block"/g)).toHaveLength(1);
  });

  it('switches the weekly chart between distance and time', async () => {
    const { runsPageHtml } = await import('../src/ui/runsPage');
    const run = buildRun(outrun2, 'a.gpx').run; // 0.50 km in 2:30
    const km = runsPageHtml([run], Date.UTC(2026, 10, 24), 'distance');
    expect(km).toContain('km per week');
    expect(km).toMatch(/metric-switch is-active" data-action="chart-metric" data-metric="distance"/);
    const time = runsPageHtml([run], Date.UTC(2026, 10, 24), 'time');
    expect(time).toContain('hours per week');
    // time is the default since 2026-12-19
    expect(runsPageHtml([run], Date.UTC(2026, 10, 24))).toContain('hours per week');
    expect(time).not.toContain('avg'); // no weekly average (removed 2026-12-09)
    expect(time).toContain('<span class="bar-value">0:03</span>'); // 2:30 rounds to 3 minutes
    expect(time).toMatch(/metric-switch is-active" data-action="chart-metric" data-metric="time"/);
    expect(time.match(/class="stack-block"/g)).toHaveLength(1);
  });

  it('shows an empty state without runs', async () => {
    const { runsPageHtml } = await import('../src/ui/runsPage');
    expect(runsPageHtml([])).toContain('No runs yet');
  });
});
