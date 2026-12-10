import { bearing, distanceKm, interpolate, wrap180, type LatLon } from '../geo/greatCircle';
import { horizonThreshold, solarPosition, sunState } from '../astro/sun';
import type { Airport, SunSide } from './types';

export interface FlightOptions {
  /** Cruise altitude used for the horizon dip. */
  altitudeFt: number;
  /** Sun within this many degrees of the nose/tail counts as ahead/behind, not a side. */
  noseTailDeg: number;
  /** Sun higher than this counts as overhead, not a side. */
  maxSideElevation: number;
  /** Sample interval, minutes. */
  stepMin: number;
}

export const DEFAULT_OPTIONS: FlightOptions = {
  altitudeFt: 35000,
  noseTailDeg: 15,
  maxSideElevation: 70,
  stepMin: 1,
};

export interface Sample extends LatLon {
  /** Minutes since departure. */
  t: number;
  utc: number;
  /** Aircraft heading, degrees from true north. */
  heading: number;
  elevation: number;
  azimuth: number;
  /** Sun bearing relative to the nose, (-180, 180]; positive = right. */
  relative: number;
  side: SunSide;
}

export interface Flight {
  from: Airport;
  to: Airport;
  depUtc: number;
  arrUtc: number;
  durationMin: number;
  distanceKm: number;
  options: FlightOptions;
  threshold: number;
  samples: Sample[];
  /** Exact state at any minute since departure. */
  at(t: number): Sample;
}

export function classify(elevation: number, relative: number, threshold: number, o: FlightOptions): SunSide {
  if (elevation <= threshold) return 'down';
  const a = Math.abs(relative);
  if (a < o.noseTailDeg) return 'ahead';
  if (a > 180 - o.noseTailDeg) return 'behind';
  if (elevation > o.maxSideElevation) return 'overhead';
  return relative > 0 ? 'right' : 'left';
}

export function buildFlight(
  from: Airport,
  to: Airport,
  depUtc: number,
  arrUtc: number,
  opts: Partial<FlightOptions> = {},
): Flight {
  const options = { ...DEFAULT_OPTIONS, ...opts };
  const durationMin = (arrUtc - depUtc) / 60000;
  if (!(durationMin > 0)) throw new Error('Arrival must be after departure.');
  const threshold = horizonThreshold(options.altitudeFt);

  const at = (tRaw: number): Sample => {
    const t = Math.max(0, Math.min(durationMin, tRaw));
    const f = t / durationMin;
    const p = interpolate(from, to, f);
    // The great circle's heading at p is the initial bearing from p to the destination.
    const heading = f < 0.999999 ? bearing(p, to) : (bearing(to, from) + 180) % 360;
    const utc = depUtc + t * 60000;
    const { elevation, azimuth } = solarPosition(p, utc, sunState(utc));
    const relative = wrap180(azimuth - heading);
    return { ...p, t, utc, heading, elevation, azimuth, relative, side: classify(elevation, relative, threshold, options) };
  };

  const n = Math.max(2, Math.ceil(durationMin / options.stepMin) + 1);
  const samples: Sample[] = [];
  for (let i = 0; i < n; i++) samples.push(at(Math.min(durationMin, i * options.stepMin)));

  return { from, to, depUtc, arrUtc, durationMin, distanceKm: distanceKm(from, to), options, threshold, samples, at };
}
