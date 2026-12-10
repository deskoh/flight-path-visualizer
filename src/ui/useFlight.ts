import { useMemo } from 'preact/hooks';
import { analyze, type Analysis } from '../model/analysis';
import { buildFlight, type Flight } from '../model/flight';
import { resolveLeg } from '../model/legs';
import type { Leg } from '../model/types';
import type { AirportIndex } from '../model/airports';

export interface Computed {
  flight: Flight;
  analysis: Analysis;
}

const cache = new Map<string, Computed>();
/** Builds the timeline and analysis for a leg (memoised by content). */
export function computeLeg(leg: Leg, airports: AirportIndex, stepMin = 1): Computed | undefined {
  const key = `${leg.from}|${leg.to}|${leg.depLocal}|${leg.arrLocal}|${stepMin}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const r = resolveLeg(leg, airports);
  if (!r) return undefined;
  const flight = buildFlight(r.from, r.to, r.depUtc, r.arrUtc, { stepMin });
  const out = { flight, analysis: analyze(flight) };
  if (cache.size > 200) cache.clear();
  cache.set(key, out);
  return out;
}

export function useComputedLeg(leg: Leg | undefined, airports: AirportIndex | null) {
  return useMemo(() => (leg && airports ? computeLeg(leg, airports) : undefined), [leg, airports]);
}
