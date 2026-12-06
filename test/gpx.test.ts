import { describe, expect, it } from 'vitest';
import { GpxError, parseGpx, parseTime } from '../src/parsers/gpx';
import { trackDistance } from '../src/analysis/distance';

// Synthetic sample files (never real runs). Points are ~100.07 m apart.
import outrun2 from './fixtures/outrun-2x.gpx?raw';
import outrun1 from './fixtures/outrun-1x.gpx?raw';
import standardHr from './fixtures/standard-hr.gpx?raw';
import routeGpx10 from './fixtures/route-gpx10.gpx?raw';
import messy from './fixtures/messy.gpx?raw';

const STEP = 100.075; // metres between neighbouring sample points

describe('parseGpx: OutRun 2.x (invalid XML in the name)', () => {
  const track = parseGpx(outrun2);

  it('reads the unescaped name and the type', () => {
    expect(track.name).toBe('Run & coffee <3');
    expect(track.type).toBe('running');
  });

  it('reads all points with time and elevation', () => {
    expect(track.segments).toHaveLength(1);
    expect(track.segments[0]).toHaveLength(6);
    expect(track.hasTime).toBe(true);
    expect(track.startTime).toBe(Date.UTC(2026, 10, 20, 8, 15, 0));
    expect(track.segments[0][0].ele).toBe(2.1);
    expect(track.warnings).toEqual([]);
  });

  it('gives the expected distance', () => {
    expect(trackDistance(track.segments)).toBeCloseTo(5 * STEP, 0);
  });
});

describe('parseGpx: OutRun 1.3 (pause = new segment, metadata time = export time)', () => {
  const track = parseGpx(outrun1);

  it('keeps the two segments apart', () => {
    expect(track.segments.map((s) => s.length)).toEqual([4, 4]);
  });

  it('takes the start time from the first point, not from the metadata', () => {
    expect(track.startTime).toBe(Date.UTC(2026, 10, 21, 8, 0, 0));
  });

  it('does not count distance across the pause', () => {
    expect(trackDistance(track.segments)).toBeCloseTo(6 * STEP, 0);
  });
});

describe('parseGpx: fractional seconds, timezone offset, heart rate', () => {
  const track = parseGpx(standardHr);

  it('converts the +01:00 time to UTC, keeping the milliseconds', () => {
    expect(track.startTime).toBe(Date.UTC(2026, 10, 22, 8, 30, 0, 250));
  });

  it('reads heart rate from the extensions', () => {
    expect(track.segments[0].map((p) => p.hr)).toEqual([121, 135, 142, 148]);
  });
});

describe('parseGpx: GPX 1.0 route without times', () => {
  const track = parseGpx(routeGpx10);

  it('imports the route but marks time as unavailable', () => {
    expect(track.name).toBe('Planned loop');
    expect(track.segments[0]).toHaveLength(4);
    expect(track.hasTime).toBe(false);
    expect(track.startTime).toBeUndefined();
    expect(trackDistance(track.segments)).toBeCloseTo(3 * STEP, 0);
  });
});

describe('parseGpx: a messy file', () => {
  const track = parseGpx(messy);

  it('reads the CDATA name', () => {
    expect(track.name).toBe('Rainy <b>intervals</b> & more');
  });

  it('skips the bad points and the duplicate, keeps the good ones', () => {
    expect(track.segments[0].map((p) => p.lat)).toEqual([52.358, 52.3589, 52.3598, 52.3607]);
    expect(track.warnings).toContain('Skipped 3 invalid points.');
  });

  it('reads a time without timezone as UTC, and a space instead of "T"', () => {
    expect(track.startTime).toBe(Date.UTC(2026, 10, 23, 7, 0, 0));
    expect(track.segments[0][1].t).toBe(Date.UTC(2026, 10, 23, 7, 0, 30));
  });

  it('ignores an elevation that is not a number', () => {
    expect(track.segments[0][2].ele).toBeUndefined();
  });
});

describe('parseGpx: times on some points only', () => {
  const pts = (withTime: number, total: number) =>
    Array.from({ length: total }, (_, i) => {
      const time = i < withTime ? `<time>2026-11-24T07:00:${String(i).padStart(2, '0')}Z</time>` : '';
      return `<trkpt lat="${52.358 + i * 0.0009}" lon="4.868">${time}</trkpt>`;
    }).join('');
  const gpx = (body: string) => `<gpx><trk><trkseg>${body}</trkseg></trk></gpx>`;

  it('drops a few untimed points when almost all have a time', () => {
    const track = parseGpx(gpx(pts(10, 11)));
    expect(track.hasTime).toBe(true);
    expect(track.segments[0]).toHaveLength(10);
    expect(track.warnings).toContain('Skipped 1 point(s) without a time.');
  });

  it('ignores all times when many points have none', () => {
    const track = parseGpx(gpx(pts(5, 10)));
    expect(track.hasTime).toBe(false);
    expect(track.segments[0]).toHaveLength(10);
    expect(track.segments[0].every((p) => p.t === undefined)).toBe(true);
  });

  it('drops a point whose time goes backwards', () => {
    const body =
      '<trkpt lat="52.358" lon="4.868"><time>2026-11-24T07:00:00Z</time></trkpt>' +
      '<trkpt lat="52.3589" lon="4.868"><time>2026-11-24T07:00:30Z</time></trkpt>' +
      '<trkpt lat="52.3598" lon="4.868"><time>2026-11-24T06:59:00Z</time></trkpt>' +
      '<trkpt lat="52.3607" lon="4.868"><time>2026-11-24T07:01:30Z</time></trkpt>';
    const track = parseGpx(gpx(body));
    expect(track.segments[0]).toHaveLength(3);
    expect(track.warnings[0]).toMatch(/earlier than the point before/);
  });
});

describe('parseGpx: files that cannot be imported', () => {
  it('rejects something that is not GPX', () => {
    expect(() => parseGpx('<html><body>hello</body></html>')).toThrow(GpxError);
  });

  it('rejects a GPX file without any valid point', () => {
    expect(() => parseGpx('<gpx><trk><trkseg><trkpt lat="x" lon="y"/></trkseg></trk></gpx>')).toThrow(
      'No valid points',
    );
  });
});

describe('parseTime', () => {
  it.each([
    ['2026-11-20T08:15:00Z', Date.UTC(2026, 10, 20, 8, 15, 0)],
    ['2026-11-20T08:15:00.5Z', Date.UTC(2026, 10, 20, 8, 15, 0, 500)],
    ['2026-11-20T08:15:00.123456Z', Date.UTC(2026, 10, 20, 8, 15, 0, 123)],
    ['2026-11-20T09:15:00+01:00', Date.UTC(2026, 10, 20, 8, 15, 0)],
    ['2026-11-20T03:15:00-0500', Date.UTC(2026, 10, 20, 8, 15, 0)],
    ['2026-11-20T08:15:00', Date.UTC(2026, 10, 20, 8, 15, 0)],
    ['2026-11-20T08:15Z', Date.UTC(2026, 10, 20, 8, 15, 0)],
    [' 2026-11-20 08:15:00z ', Date.UTC(2026, 10, 20, 8, 15, 0)],
  ])('reads %s', (raw, expected) => {
    expect(parseTime(raw)).toBe(expected);
  });

  it.each(['', 'yesterday', '2026-13-01T00:00:00Z', '2026-11-20T25:00:00Z', '20-11-2026 08:15'])(
    'refuses %s',
    (raw) => {
      expect(parseTime(raw)).toBeUndefined();
    },
  );
});
