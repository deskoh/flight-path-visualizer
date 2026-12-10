import { describe, expect, it } from 'vitest';
import { horizonThreshold, solarPosition, sunState } from '../src/astro/sun';

describe('sun', () => {
  it('June solstice declination and equation of time (NOAA)', () => {
    const s = sunState(Date.UTC(2024, 5, 20, 20, 51));
    expect(s.declination).toBeCloseTo(23.44, 1);
    expect(s.equationOfTime).toBeCloseTo(-1.7, 0);
  });
  it('March equinox declination ≈ 0', () => {
    expect(sunState(Date.UTC(2024, 2, 20, 3, 6)).declination).toBeCloseTo(0, 1);
  });
  it('subsolar longitude is near 0 at 12:00 UTC (offset by equation of time)', () => {
    const s = sunState(Date.UTC(2024, 10, 3, 12, 0)); // EoT ≈ +16.4 min
    expect(s.subsolar.lon).toBeCloseTo(-16.4 / 4, 0);
  });
  it('noon elevation at Greenwich in June', () => {
    const p = solarPosition({ lat: 51.4769, lon: 0 }, Date.UTC(2024, 5, 21, 12, 2));
    expect(p.elevation).toBeCloseTo(90 - 51.4769 + 23.43, 0);
    expect(p.azimuth).toBeCloseTo(180, -1);
  });
  it('Sydney sunrise on 10 Dec 2026 is about 05:39 AEDT (18:39 UTC on the 9th)', () => {
    const syd = { lat: -33.8688, lon: 151.2093 };
    const at = (min: number) => solarPosition(syd, Date.UTC(2026, 11, 9, 18, min)).elevation;
    // Ground-level threshold −0.833° is crossed within a couple of minutes of 18:39.
    expect(at(37)).toBeLessThan(-0.833);
    expect(at(41)).toBeGreaterThan(-0.833);
    // Sun rises in the east-south-east in the southern summer.
    expect(solarPosition(syd, Date.UTC(2026, 11, 9, 18, 39)).azimuth).toBeGreaterThan(110);
  });
  it('horizon dip at cruise', () => {
    expect(horizonThreshold(0)).toBeCloseTo(-0.833, 3);
    expect(horizonThreshold(35000)).toBeCloseTo(-3.86, 1);
  });
});
