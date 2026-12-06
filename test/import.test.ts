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
    expect(summary.failed).toEqual([{ file: 'photo.jpg', reason: 'This does not look like a GPX file.' }]);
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
    const html = runsPageHtml([run], { year: 2026, month: 10, open: true }, Date.UTC(2026, 10, 24));
    expect(html).toContain('Run &amp; coffee &lt;3');
    expect(html).not.toContain('Run & coffee <3');
    expect(html).toContain('November 2026');
    // a ticket: km on the stub, then the name, with date, time and pace once
    expect(html).toContain('<span class="stub-km">0.5</span>');
    expect(html).toContain('Fri 20 Nov · 2:30 · 5:00/km');
    expect(html).toContain('class="ticket-route"');
    expect(html.match(/cal-dot is-run/g)).toHaveLength(1);
  });

  it('shows an empty state without runs', async () => {
    const { runsPageHtml } = await import('../src/ui/runsPage');
    expect(runsPageHtml([], { year: 2026, month: 11, open: true })).toContain('No runs yet');
  });
});
