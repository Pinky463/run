import { expect, it } from 'vitest';
import { buildRun } from '../src/import/importRuns';
import { kmSplits } from '../src/analysis/splits';
import sample from './fixtures/sample-5k.gpx?raw';

it('reads the 5 km sample loop with sensible numbers', () => {
  const { run } = buildRun(sample, 'sample-5k.gpx');
  const s = run.stats;
  expect(s.distance / 1000).toBeGreaterThan(4.9);
  expect(s.distance / 1000).toBeLessThan(5.8);
  expect(s.pace! / 60).toBeGreaterThan(4.5); // between 4:30 and 6:00 per km
  expect(s.pace! / 60).toBeLessThan(6);
  expect(kmSplits(run.segments).length).toBeGreaterThanOrEqual(5);
});
