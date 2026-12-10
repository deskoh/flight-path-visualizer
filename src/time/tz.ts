import { DateTime } from 'luxon';

export interface UtcResult {
  ok: boolean;
  ms: number;
  error?: string;
  warning?: string;
}

/** Convert a local wall-clock time ("YYYY-MM-DDTHH:mm") in an IANA zone to UTC epoch ms. */
export function localToUtc(local: string, zone: string): UtcResult {
  if (!local) return { ok: false, ms: NaN, error: 'Enter a date and time.' };
  const dt = DateTime.fromISO(local, { zone });
  if (!dt.isValid) return { ok: false, ms: NaN, error: `Invalid time: ${dt.invalidExplanation ?? local}` };
  const result: UtcResult = { ok: true, ms: dt.toMillis() };
  const normalized = local.slice(0, 16);
  if (dt.toFormat("yyyy-MM-dd'T'HH:mm") !== normalized) {
    result.warning = `${normalized.replace('T', ' ')} does not exist in ${zone} (clocks go forward); using ${dt.toFormat('HH:mm')}.`;
  } else if (dt.getPossibleOffsets().length > 1) {
    result.warning = `${normalized.replace('T', ' ')} happens twice in ${zone} (clocks go back); using the first.`;
  }
  return result;
}

export function formatInZone(ms: number, zone: string, fmt = 'HH:mm'): string {
  return DateTime.fromMillis(ms, { zone }).toFormat(fmt);
}

/** "5 h 20 min" style duration. */
export function formatDuration(minutes: number): string {
  const m = Math.round(minutes);
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return `${r} min`;
  return r === 0 ? `${h} h` : `${h} h ${r} min`;
}

/** "about 5 hours" style rounding to the nearest half hour (or minutes under an hour). */
export function approxHours(minutes: number): string {
  if (minutes < 55) return `${Math.max(5, Math.round(minutes / 5) * 5)} minutes`;
  const h = Math.round(minutes / 30) / 2;
  return `${h} hour${h === 1 ? '' : 's'}`;
}

/** "+7 hrs" / "+7.5 hrs" / "+40 min" offset since departure. */
export function formatOffset(minutes: number): string {
  if (minutes < 60) return `+${Math.round(minutes)} min`;
  const h = Math.round(minutes / 30) / 2;
  return `+${h} hr${h === 1 ? '' : 's'}`;
}
