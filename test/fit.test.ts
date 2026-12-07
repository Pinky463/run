import { describe, expect, it } from 'vitest';
import { Encoder, Profile, type Mesg } from '@garmin/fitsdk';
import { parseFit } from '../src/parsers/fit';
import { looksLikeFit } from '../src/parsers/fitHeader';
import { importFiles, type RunSink } from '../src/import/importRuns';
import type { Run } from '../src/model/run';

const SEMI = 2 ** 31 / 180; // semicircles per degree
const START = new Date(Date.UTC(2026, 10, 20, 8, 0, 0));
const at = (s: number) => new Date(START.getTime() + s * 1000);

/**
 * A made-up FIT activity: 60 s running north at ~3 m/s, a 2-minute pause,
 * then 60 s more. Built with Garmin's own encoder, so it is a real FIT file.
 */
function syntheticFit(opts: { gps?: boolean; name?: string; laps?: boolean } = {}): Uint8Array {
  const gps = opts.gps ?? true;
  const encoder = new Encoder();
  // The SDK's types only list the common fields; the encoder accepts any profile field.
  const enc = { onMesg: (num: number, fields: Record<string, unknown>) => encoder.onMesg(num, fields as Mesg) };
  enc.onMesg(Profile.MesgNum.FILE_ID, { manufacturer: 'development', product: 1, timeCreated: START, type: 'activity' });
  if (opts.name) enc.onMesg(Profile.MesgNum.WORKOUT, { wktName: opts.name, sport: 'running' });
  enc.onMesg(Profile.MesgNum.EVENT, { timestamp: at(0), event: 'timer', eventType: 'start' });
  const point = (s: number, metres: number) =>
    enc.onMesg(Profile.MesgNum.RECORD, {
      timestamp: at(s),
      ...(gps ? { positionLat: Math.round((52 + metres / 111195) * SEMI), positionLong: Math.round(4.9 * SEMI) } : {}),
      altitude: 10 + s / 60,
      heartRate: 140 + (s % 10),
    });
  for (let s = 0; s <= 60; s += 5) point(s, s * 3);
  enc.onMesg(Profile.MesgNum.EVENT, { timestamp: at(61), event: 'timer', eventType: 'stop' });
  point(120, 200); // recorded while paused: left out
  enc.onMesg(Profile.MesgNum.EVENT, { timestamp: at(180), event: 'timer', eventType: 'start' });
  for (let s = 180; s <= 240; s += 5) point(s, 200 + (s - 180) * 3);
  enc.onMesg(Profile.MesgNum.EVENT, { timestamp: at(241), event: 'timer', eventType: 'stopAll' });
  if (opts.laps) {
    // warm-up 0–30 s, rep 30–60 s (named step), then after the pause: recovery, rep, cool-down
    enc.onMesg(Profile.MesgNum.WORKOUT_STEP, { messageIndex: 1, wktStepName: '400 m fast', intensity: 'interval' });
    const lap = (start: number, end: number, dist: number, intensity: string, step?: number) =>
      enc.onMesg(Profile.MesgNum.LAP, { timestamp: at(end), startTime: at(start), totalDistance: dist, totalTimerTime: end - start, intensity, avgHeartRate: 150, ...(step !== undefined ? { wktStepIndex: step } : {}) });
    lap(0, 30, 80, 'warmup');
    lap(30, 61, 100, 'interval', 1);
    lap(180, 200, 50, 'recovery');
    lap(200, 230, 100, 'interval');
    lap(230, 241, 30, 'cooldown');
  }
  enc.onMesg(Profile.MesgNum.SESSION, { timestamp: at(241), startTime: START, sport: 'running', totalElapsedTime: 241, totalTimerTime: 120 });
  return encoder.close();
}

describe('FIT import', () => {
  it('recognises a FIT file by its header', () => {
    expect(looksLikeFit(syntheticFit())).toBe(true);
    expect(looksLikeFit(new TextEncoder().encode('<?xml version="1.0"?><gpx>'))).toBe(false);
  });

  it('reads points with time, elevation and heart rate, split at the pause', () => {
    const track = parseFit(syntheticFit({ name: 'Easy 5k' }));
    expect(track.name).toBe('Easy 5k');
    expect(track.type).toBe('running');
    expect(track.hasTime).toBe(true);
    expect(track.startTime).toBe(START.getTime());
    expect(track.segments).toHaveLength(2);
    expect(track.segments[0]).toHaveLength(13);
    expect(track.segments[1]).toHaveLength(13);
    const p = track.segments[0][0];
    expect(p.lat).toBeCloseTo(52, 5);
    expect(p.lon).toBeCloseTo(4.9, 5);
    expect(p.ele).toBeCloseTo(10, 0);
    expect(p.hr).toBe(140);
  });

  it('explains when there is no GPS (treadmill)', () => {
    expect(() => parseFit(syntheticFit({ gps: false }))).toThrow(/no GPS points/);
  });

  it('imports FIT and GPX files side by side, skipping the same FIT run twice', async () => {
    const runs: Run[] = [];
    const sink: RunSink = { allRuns: async () => [...runs], addRun: async (r) => void runs.push(r) };
    const bytes = syntheticFit();
    const fitFile = (name: string) => ({ name, text: async () => '', arrayBuffer: async () => bytes.slice().buffer });
    const summary = await importFiles([fitFile('a.fit'), fitFile('a-again.fit')], sink);
    expect(summary.failed).toEqual([]);
    expect(summary.imported).toHaveLength(1);
    expect(summary.duplicates).toEqual(['a-again.fit']);
    const run = summary.imported[0];
    expect(run.source).toBe('fit');
    expect(run.stats.duration).toBe(120); // the pause is not counted
    expect(run.stats.distance).toBeCloseTo(360, -1);
  });

  it('reads laps with their kind, step name, distance, time and heart rate', () => {
    expect(parseFit(syntheticFit()).laps).toBeUndefined();
    const laps = parseFit(syntheticFit({ laps: true })).laps!;
    expect(laps).toHaveLength(5);
    expect(laps[0]).toMatchObject({ start: START.getTime(), distance: 80, duration: 30, intensity: 'warmup', avgHr: 150 });
    expect(laps[1]).toMatchObject({ intensity: 'interval', name: '400 m fast' });
    expect(laps[3].name).toBeUndefined();
  });

  it('shows a Laps tab with reps in colour and the rest quiet', async () => {
    const { runPageHtml } = await import('../src/ui/runPage');
    const runs: Run[] = [];
    const sink: RunSink = { allRuns: async () => [...runs], addRun: async (r) => void runs.push(r) };
    const bytes = syntheticFit({ laps: true });
    await importFiles([{ name: 'i.fit', text: async () => '', arrayBuffer: async () => bytes.slice().buffer }], sink);
    const run = runs[0];
    expect(runPageHtml(run, { zone: 0, editing: false })).toContain('data-tab-id="laps"');
    const html = runPageHtml(run, { zone: 0, editing: false, tab: 'laps' });
    expect(html).toContain('2 reps · avg 5:05/km'); // 200 m in 31 + 30 s
    expect(html).toContain('400 m fast');
    expect(html).toContain('Rep 2');
    expect(html).toContain('Warm-up');
    expect(html.match(/class="lap is-work"/g)).toHaveLength(2);
    expect(html.match(/class="lap is-easy"/g)).toHaveLength(3);
  });
});
