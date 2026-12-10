import { distanceKm } from '../geo/greatCircle';
import { localToUtc } from '../time/tz';
import type { AirportIndex } from './airports';
import type { Airport, Leg } from './types';

export interface LegInput {
  from: string;
  to: string;
  depLocal: string;
  arrLocal: string;
  flightNo?: string;
  notes?: string;
}

export interface ResolvedLeg {
  from: Airport;
  to: Airport;
  depUtc: number;
  arrUtc: number;
  durationMin: number;
  distanceKm: number;
}

export interface Validation {
  errors: Partial<Record<keyof LegInput | 'form', string>>;
  warnings: string[];
  resolved?: ResolvedLeg;
}

export function validateLeg(input: LegInput, airports: AirportIndex): Validation {
  const errors: Validation['errors'] = {};
  const warnings: string[] = [];
  const from = airports.get(input.from);
  const to = airports.get(input.to);
  if (!input.from.trim()) errors.from = 'Enter a departure airport.';
  else if (!from) errors.from = `Unknown airport code “${input.from.toUpperCase()}”.`;
  if (!input.to.trim()) errors.to = 'Enter an arrival airport.';
  else if (!to) errors.to = `Unknown airport code “${input.to.toUpperCase()}”.`;
  if (from && to && from.iata === to.iata) errors.to = 'Arrival airport must differ from departure.';

  const dep = from ? localToUtc(input.depLocal, from.tz) : undefined;
  const arr = to ? localToUtc(input.arrLocal, to.tz) : undefined;
  if (!input.depLocal) errors.depLocal = 'Enter the departure time.';
  else if (dep && !dep.ok) errors.depLocal = dep.error;
  if (!input.arrLocal) errors.arrLocal = 'Enter the arrival time.';
  else if (arr && !arr.ok) errors.arrLocal = arr.error;
  if (dep?.warning) warnings.push(dep.warning);
  if (arr?.warning) warnings.push(arr.warning);

  if (from && to && dep?.ok && arr?.ok && !errors.to) {
    const durationMin = (arr.ms - dep.ms) / 60000;
    const km = distanceKm(from, to);
    if (durationMin <= 0) {
      errors.arrLocal = 'Arrival is before departure once time zones are applied. Check the dates.';
    } else {
      const speed = km / (durationMin / 60);
      if (speed > 1100) warnings.push(`That is ${Math.round(speed)} km/h over the ground — faster than airliners fly. Check the times.`);
      else if (speed < 200 && km > 300) warnings.push(`That is only ${Math.round(speed)} km/h over the ground. Check the times.`);
      if (durationMin > 22 * 60) warnings.push('Longer than any scheduled non-stop flight. Check the dates.');
      return { errors, warnings, resolved: { from, to, depUtc: dep.ms, arrUtc: arr.ms, durationMin, distanceKm: km } };
    }
  }
  return { errors, warnings };
}

export function resolveLeg(leg: Leg, airports: AirportIndex): ResolvedLeg | undefined {
  return validateLeg(leg, airports).resolved;
}

export function newId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

export function normalizeInput(input: LegInput): LegInput {
  return {
    from: input.from.trim().toUpperCase(),
    to: input.to.trim().toUpperCase(),
    depLocal: input.depLocal.slice(0, 16),
    arrLocal: input.arrLocal.slice(0, 16),
    flightNo: input.flightNo?.trim().toUpperCase() || undefined,
    notes: input.notes?.trim() || undefined,
  };
}

/** Checks an object from an import file and returns a Leg, or undefined if malformed. */
export function parseLeg(x: unknown): Leg | undefined {
  if (!x || typeof x !== 'object') return undefined;
  const o = x as Record<string, unknown>;
  const str = (k: string) => (typeof o[k] === 'string' ? (o[k] as string) : undefined);
  const timeRe = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
  const from = str('from');
  const to = str('to');
  const depLocal = str('depLocal');
  const arrLocal = str('arrLocal');
  if (!from || !to || !depLocal || !arrLocal || !timeRe.test(depLocal) || !timeRe.test(arrLocal)) return undefined;
  const now = Date.now();
  return {
    id: str('id') || newId(),
    ...normalizeInput({ from, to, depLocal, arrLocal, flightNo: str('flightNo'), notes: str('notes') }),
    createdAt: typeof o.createdAt === 'number' ? o.createdAt : now,
    updatedAt: typeof o.updatedAt === 'number' ? o.updatedAt : now,
  };
}
