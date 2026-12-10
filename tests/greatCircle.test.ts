import { describe, expect, it } from 'vitest';
import { bearing, destination, distanceKm, interpolate, wrap180 } from '../src/geo/greatCircle';

const JFK = { lat: 40.6398, lon: -73.7789 };
const LHR = { lat: 51.4706, lon: -0.4619 };
const SIN = { lat: 1.3502, lon: 103.994 };

describe('great circle', () => {
  it('distances match known routes', () => {
    expect(distanceKm(JFK, LHR)).toBeCloseTo(5540, -1.5);
    expect(distanceKm(SIN, LHR)).toBeGreaterThan(10850);
    expect(distanceKm(SIN, LHR)).toBeLessThan(10900);
  });
  it('initial bearing JFK→LHR is north-east (~51°)', () => {
    expect(bearing(JFK, LHR)).toBeCloseTo(51, 0);
  });
  it('interpolation hits endpoints and stays on the circle', () => {
    expect(interpolate(JFK, LHR, 0).lat).toBeCloseTo(JFK.lat, 6);
    expect(interpolate(JFK, LHR, 1).lon).toBeCloseTo(LHR.lon, 6);
    const mid = interpolate(JFK, LHR, 0.5);
    expect(distanceKm(JFK, mid)).toBeCloseTo(distanceKm(mid, LHR), 3);
    // The great circle bulges north of both endpoints.
    expect(mid.lat).toBeGreaterThan(LHR.lat);
  });
  it('handles routes across the date line', () => {
    const SYD = { lat: -33.9461, lon: 151.177 };
    const SCL = { lat: -33.393, lon: -70.7858 };
    const mid = interpolate(SYD, SCL, 0.5);
    expect(mid.lon).toBeLessThan(-120); // just east of the date line, not over Africa
    expect(mid.lon).toBeGreaterThan(-160);
    expect(mid.lat).toBeLessThan(-50); // dips south towards Antarctica
  });
  it('destination is the inverse of bearing/distance', () => {
    const p = destination(JFK, 51, 10);
    expect(bearing(JFK, p)).toBeCloseTo(51, 6);
    expect(distanceKm(JFK, p)).toBeCloseTo((10 * Math.PI * 6371.0088) / 180, 3);
  });
  it('wrap180', () => {
    expect(wrap180(190)).toBe(-170);
    expect(wrap180(-190)).toBe(170);
    expect(wrap180(180)).toBe(180);
  });
});
