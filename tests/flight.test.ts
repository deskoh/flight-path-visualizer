import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { AirportIndex } from '../src/model/airports';
import { buildFlight, classify, DEFAULT_OPTIONS } from '../src/model/flight';
import { analyze } from '../src/model/analysis';
import { validateLeg } from '../src/model/legs';
import { localToUtc } from '../src/time/tz';

const airports = new AirportIndex(JSON.parse(readFileSync(new URL('../src/data/airports.json', import.meta.url), 'utf8')));

describe('side classification', () => {
  const th = -3.8;
  it('heading north with the sun due east is right', () => {
    expect(classify(20, 90, th, DEFAULT_OPTIONS)).toBe('right');
    expect(classify(20, -90, th, DEFAULT_OPTIONS)).toBe('left');
  });
  it('nose, tail, overhead and below horizon', () => {
    expect(classify(20, 5, th, DEFAULT_OPTIONS)).toBe('ahead');
    expect(classify(20, 175, th, DEFAULT_OPTIONS)).toBe('behind');
    expect(classify(80, 90, th, DEFAULT_OPTIONS)).toBe('overhead');
    expect(classify(-5, 90, th, DEFAULT_OPTIONS)).toBe('down');
  });
});

describe('time zones', () => {
  it('local → UTC with DST', () => {
    expect(localToUtc('2026-12-10T11:00', 'Australia/Sydney').ms).toBe(Date.UTC(2026, 11, 10, 0, 0)); // AEDT +11
    expect(localToUtc('2026-07-10T11:00', 'Australia/Sydney').ms).toBe(Date.UTC(2026, 6, 10, 1, 0)); // AEST +10
  });
  it('warns on DST gaps and overlaps', () => {
    expect(localToUtc('2026-03-29T00:30', 'Europe/London').warning).toBeUndefined();
    expect(localToUtc('2026-03-29T01:30', 'Europe/London').warning).toMatch(/does not exist/);
    expect(localToUtc('2026-03-29T01:30', 'Europe/Berlin').warning).toBeUndefined();
    expect(localToUtc('2026-03-29T02:30', 'Europe/Berlin').warning).toMatch(/does not exist/);
    expect(localToUtc('2026-10-25T02:30', 'Europe/Berlin').warning).toMatch(/twice/);
  });
});

describe('flights', () => {
  it('airport search ranks exact codes first', () => {
    expect(airports.search('syd')[0].iata).toBe('SYD');
    expect(airports.search('santiago').some((a) => a.iata === 'SCL')).toBe(true);
  });

  it('SYD→SCL midday departure matches the reference: sunset ~+7 h and sunrise ~+9.5 h, both on the right', () => {
    // dep SYD 11:00 AEDT (UTC+11), arr SCL 10:30 CLST same day (UTC−3) → 13.5 h.
    const v = validateLeg({ from: 'SYD', to: 'SCL', depLocal: '2026-12-10T11:00', arrLocal: '2026-12-10T10:30' }, airports);
    expect(v.errors).toEqual({});
    const r = v.resolved!;
    expect(r.durationMin).toBe(13.5 * 60);
    const flight = buildFlight(r.from, r.to, r.depUtc, r.arrUtc);
    const a = analyze(flight);
    // Heading towards Antarctica in the southern summer, the low evening sun sits to the right.
    expect(a.best).toBe('right');
    expect(a.events.map((e) => [e.type, e.side])).toEqual([['sunset', 'right'], ['sunrise', 'right']]);
    expect(a.events[0].t / 60).toBeCloseTo(7.2, 0);
    expect(a.events[1].t / 60).toBeCloseTo(9.4, 0);
    const sum = Object.values(a.minutes).reduce((x, y) => x + y, 0);
    expect(sum).toBeCloseTo(flight.durationMin, 6);
  });

  it('SIN→LHR overnight in December lands before sunrise; LHR→SIN eastbound sees one', () => {
    const w = validateLeg({ from: 'SIN', to: 'LHR', depLocal: '2026-12-10T23:30', arrLocal: '2026-12-11T06:10' }, airports).resolved!;
    expect(w.durationMin).toBe(14 * 60 + 40);
    expect(analyze(buildFlight(w.from, w.to, w.depUtc, w.arrUtc)).events).toEqual([]);
    const v = validateLeg({ from: 'LHR', to: 'SIN', depLocal: '2026-12-10T21:00', arrLocal: '2026-12-11T17:50' }, airports);
    const r = v.resolved!;
    expect(r.durationMin).toBe(12 * 60 + 50);
    const a = analyze(buildFlight(r.from, r.to, r.depUtc, r.arrUtc));
    expect(a.events.some((e) => e.type === 'sunrise')).toBe(true);
  });

  it('JFK→HKG polar route samples stay finite', () => {
    const v = validateLeg({ from: 'JFK', to: 'HKG', depLocal: '2026-06-10T01:00', arrLocal: '2026-06-11T05:30' }, airports);
    const f = buildFlight(v.resolved!.from, v.resolved!.to, v.resolved!.depUtc, v.resolved!.arrUtc);
    expect(f.samples.every((s) => Number.isFinite(s.lat) && Number.isFinite(s.heading))).toBe(true);
    expect(Math.max(...f.samples.map((s) => s.lat))).toBeGreaterThan(70);
  });

  it('crossing the date line eastbound can "arrive before it leaves"', () => {
    // AKL 19:00 NZDT (UTC+13) → HNL 05:30 HST (UTC−10) same calendar day: valid, 9.5 h.
    const v = validateLeg({ from: 'AKL', to: 'HNL', depLocal: '2026-12-10T19:00', arrLocal: '2026-12-10T05:30' }, airports);
    expect(v.errors).toEqual({});
    expect(v.resolved!.durationMin).toBe(9.5 * 60);
  });

  it('validation errors', () => {
    expect(validateLeg({ from: 'XXX', to: 'SYD', depLocal: '2026-01-01T10:00', arrLocal: '2026-01-01T12:00' }, airports).errors.from).toBeDefined();
    expect(validateLeg({ from: 'SYD', to: 'SYD', depLocal: '2026-01-01T10:00', arrLocal: '2026-01-01T12:00' }, airports).errors.to).toBeDefined();
    expect(validateLeg({ from: 'SYD', to: 'MEL', depLocal: '2026-01-01T10:00', arrLocal: '2026-01-01T09:00' }, airports).errors.arrLocal).toMatch(/before/);
    expect(validateLeg({ from: 'SYD', to: 'LHR', depLocal: '2026-01-01T10:00', arrLocal: '2026-01-01T12:00' }, airports).warnings[0]).toMatch(/faster/);
  });
});
