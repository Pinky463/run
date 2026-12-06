import { describe, expect, it } from 'vitest';
import { haversine, trackDistance } from '../src/analysis/distance';

describe('haversine', () => {
  it('is zero for the same point', () => {
    expect(haversine({ lat: 52.358, lon: 4.868 }, { lat: 52.358, lon: 4.868 })).toBe(0);
  });

  it('gives ~111.2 km for one degree of latitude', () => {
    expect(haversine({ lat: 0, lon: 0 }, { lat: 1, lon: 0 })).toBeCloseTo(111_195, -1);
  });

  it('gives a shorter distance for one degree of longitude far from the equator', () => {
    // At 60° north, a degree of longitude is about half as long as at the equator.
    expect(haversine({ lat: 60, lon: 0 }, { lat: 60, lon: 1 })).toBeCloseTo(55_597, -1);
  });
});

describe('trackDistance', () => {
  const p = (lat: number) => ({ lat, lon: 4.868 });

  it('adds up the distance within a segment', () => {
    expect(trackDistance([[p(52.358), p(52.3589), p(52.3598)]])).toBeCloseTo(200.15, 1);
  });

  it('does not count the gap between segments', () => {
    expect(trackDistance([[p(52.358), p(52.3589)], [p(52.5), p(52.5009)]])).toBeCloseTo(200.15, 1);
  });

  it('is zero for no points or a single point', () => {
    expect(trackDistance([])).toBe(0);
    expect(trackDistance([[p(52.358)]])).toBe(0);
  });
});
