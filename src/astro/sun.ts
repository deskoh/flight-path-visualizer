// Solar position from the NOAA solar calculator equations (accuracy ~0.01° for 1800–2100).
import { D2R, R2D, bearing, type LatLon } from '../geo/greatCircle';

export interface SunState {
  /** Declination, degrees. */
  declination: number;
  /** Equation of time, minutes. */
  equationOfTime: number;
  /** Point on Earth where the sun is straight overhead. */
  subsolar: LatLon;
}

export function sunState(utcMs: number): SunState {
  const jd = utcMs / 86400000 + 2440587.5;
  const T = (jd - 2451545) / 36525;
  const L0 = (((280.46646 + T * (36000.76983 + T * 0.0003032)) % 360) + 360) % 360;
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const Mr = M * D2R;
  const C =
    Math.sin(Mr) * (1.914602 - T * (0.004817 + 0.000014 * T)) +
    Math.sin(2 * Mr) * (0.019993 - 0.000101 * T) +
    Math.sin(3 * Mr) * 0.000289;
  const trueLong = L0 + C;
  const Ω = (125.04 - 1934.136 * T) * D2R;
  const λ = (trueLong - 0.00569 - 0.00478 * Math.sin(Ω)) * D2R;
  const ε0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60;
  const ε = (ε0 + 0.00256 * Math.cos(Ω)) * D2R;
  const declination = Math.asin(Math.sin(ε) * Math.sin(λ)) * R2D;

  const y = Math.tan(ε / 2) ** 2;
  const L0r = L0 * D2R;
  const equationOfTime =
    4 *
    R2D *
    (y * Math.sin(2 * L0r) -
      2 * e * Math.sin(Mr) +
      4 * e * y * Math.sin(Mr) * Math.cos(2 * L0r) -
      0.5 * y * y * Math.sin(4 * L0r) -
      1.25 * e * e * Math.sin(2 * Mr));

  // True solar time is 720 min (noon) where the sun is overhead.
  const minutesUtc = ((utcMs % 86400000) + 86400000) % 86400000 / 60000;
  const lon = (720 - minutesUtc - equationOfTime) / 4;
  return { declination, equationOfTime, subsolar: { lat: declination, lon: ((lon + 540) % 360) - 180 } };
}

export interface SolarPosition {
  /** Geometric elevation above the astronomical horizon, degrees (no refraction). */
  elevation: number;
  /** Azimuth, degrees clockwise from true north. */
  azimuth: number;
}

/** Sun elevation and azimuth seen from p at the given time. */
export function solarPosition(p: LatLon, utcMs: number, state = sunState(utcMs)): SolarPosition {
  const s = state.subsolar;
  const φ = p.lat * D2R;
  const δ = s.lat * D2R;
  const H = (p.lon - s.lon) * D2R;
  const sinEl = Math.sin(φ) * Math.sin(δ) + Math.cos(φ) * Math.cos(δ) * Math.cos(H);
  const elevation = Math.asin(Math.max(-1, Math.min(1, sinEl))) * R2D;
  // The sun's azimuth is the initial great-circle bearing towards the subsolar point.
  return { elevation, azimuth: bearing(p, s) };
}

/**
 * Sun elevation at which the sun's upper limb touches the visible horizon for an observer
 * at the given altitude: standard refraction + semi-diameter (0.833°) plus horizon dip.
 */
export function horizonThreshold(altitudeFt: number): number {
  const h = Math.max(0, altitudeFt) * 0.3048;
  const dip = 0.0293 * Math.sqrt(h); // degrees, includes typical terrestrial refraction
  return -0.833 - dip;
}
