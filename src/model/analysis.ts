import type { Flight } from './flight';
import type { Side, SunSide } from './types';

export interface Segment {
  side: SunSide;
  start: number; // minutes since departure
  end: number;
}

export interface SunEvent {
  type: 'sunrise' | 'sunset';
  t: number;
  lat: number;
  lon: number;
  /** Where the sun rises/sets relative to the aircraft. */
  side: Side | 'ahead' | 'behind';
}

export interface Analysis {
  segments: Segment[];
  minutes: Record<SunSide, number>;
  events: SunEvent[];
  /** Side with the most sun, or null if the sun never shines on either side. */
  best: Side | null;
  bestMinutes: number;
  /** True when both sides get substantial sun. */
  mixed: boolean;
  headline: string;
}

export function analyze(flight: Flight): Analysis {
  const { samples } = flight;
  const segments: Segment[] = [];
  for (let i = 0; i < samples.length - 1; i++) {
    const s = samples[i];
    const end = samples[i + 1].t;
    const last = segments[segments.length - 1];
    if (last && last.side === s.side) last.end = end;
    else segments.push({ side: s.side, start: s.t, end });
  }

  const minutes: Record<SunSide, number> = { left: 0, right: 0, ahead: 0, behind: 0, overhead: 0, down: 0 };
  for (const seg of segments) minutes[seg.side] += seg.end - seg.start;

  const events: SunEvent[] = [];
  const f = (t: number) => flight.at(t).elevation - flight.threshold;
  for (let i = 0; i < samples.length - 1; i++) {
    const a = samples[i].elevation - flight.threshold;
    const b = samples[i + 1].elevation - flight.threshold;
    if (a <= 0 === b <= 0) continue;
    // Refine the crossing by bisection.
    let lo = samples[i].t;
    let hi = samples[i + 1].t;
    for (let k = 0; k < 30; k++) {
      const mid = (lo + hi) / 2;
      if (f(mid) <= 0 === a <= 0) lo = mid;
      else hi = mid;
    }
    const s = flight.at((lo + hi) / 2);
    events.push({ type: a <= 0 ? 'sunrise' : 'sunset', t: s.t, lat: s.lat, lon: s.lon, side: relativeSide(s.relative, flight.options.noseTailDeg) });
  }

  const best: Side | null = minutes.left === 0 && minutes.right === 0 ? null : minutes.right >= minutes.left ? 'right' : 'left';
  const bestMinutes = best ? minutes[best] : 0;
  const other = best === 'right' ? minutes.left : minutes.right;
  const mixed = best !== null && other >= 45 && other >= 0.4 * bestMinutes;

  let headline: string;
  if (best === null) {
    headline = minutes.down >= flight.durationMin - 1 ? 'The sun stays down for the whole flight.' : 'The sun stays near the nose, tail or overhead.';
  } else if (mixed) {
    headline = 'Both sides get sun on this flight.';
  } else {
    headline = `${best === 'right' ? 'Right' : 'Left'} side gets the sun.`;
  }

  return { segments, minutes, events, best, bestMinutes, mixed, headline };
}

export function relativeSide(relative: number, noseTailDeg: number): Side | 'ahead' | 'behind' {
  const a = Math.abs(relative);
  if (a < noseTailDeg) return 'ahead';
  if (a > 180 - noseTailDeg) return 'behind';
  return relative > 0 ? 'right' : 'left';
}
