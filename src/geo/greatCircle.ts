// Great-circle helpers on a spherical Earth.
export const D2R = Math.PI / 180;
export const R2D = 180 / Math.PI;
export const EARTH_RADIUS_KM = 6371.0088;

export interface LatLon {
  lat: number;
  lon: number;
}
type Vec3 = [number, number, number];

export function toVec({ lat, lon }: LatLon): Vec3 {
  const φ = lat * D2R;
  const λ = lon * D2R;
  return [Math.cos(φ) * Math.cos(λ), Math.cos(φ) * Math.sin(λ), Math.sin(φ)];
}

export function toLatLon([x, y, z]: Vec3): LatLon {
  return { lat: Math.atan2(z, Math.hypot(x, y)) * R2D, lon: Math.atan2(y, x) * R2D };
}

/** Angle between two points, in radians (haversine form, stable for short distances). */
export function centralAngle(a: LatLon, b: LatLon): number {
  const φ1 = a.lat * D2R;
  const φ2 = b.lat * D2R;
  const dφ = φ2 - φ1;
  const dλ = (b.lon - a.lon) * D2R;
  const h = Math.sin(dφ / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin(dλ / 2) ** 2;
  return 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function distanceKm(a: LatLon, b: LatLon): number {
  return centralAngle(a, b) * EARTH_RADIUS_KM;
}

/** Point a fraction f (0..1) of the way along the great circle from a to b. */
export function interpolate(a: LatLon, b: LatLon, f: number): LatLon {
  const ω = centralAngle(a, b);
  const s = Math.sin(ω);
  if (s < 1e-9) return f < 0.5 ? { ...a } : { ...b }; // same (or antipodal) points
  const va = toVec(a);
  const vb = toVec(b);
  const ka = Math.sin((1 - f) * ω) / s;
  const kb = Math.sin(f * ω) / s;
  return toLatLon([ka * va[0] + kb * vb[0], ka * va[1] + kb * vb[1], ka * va[2] + kb * vb[2]]);
}

/** Initial compass bearing from a towards b, degrees clockwise from north in [0, 360). */
export function bearing(a: LatLon, b: LatLon): number {
  const φ1 = a.lat * D2R;
  const φ2 = b.lat * D2R;
  const dλ = (b.lon - a.lon) * D2R;
  const y = Math.sin(dλ) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(dλ);
  return (Math.atan2(y, x) * R2D + 360) % 360;
}

/** Point reached by travelling angleDeg (arc degrees) from p on the given bearing. */
export function destination(p: LatLon, bearingDeg: number, angleDeg: number): LatLon {
  const φ1 = p.lat * D2R;
  const λ1 = p.lon * D2R;
  const θ = bearingDeg * D2R;
  const δ = angleDeg * D2R;
  const φ2 = Math.asin(Math.sin(φ1) * Math.cos(δ) + Math.cos(φ1) * Math.sin(δ) * Math.cos(θ));
  const λ2 = λ1 + Math.atan2(Math.sin(θ) * Math.sin(δ) * Math.cos(φ1), Math.cos(δ) - Math.sin(φ1) * Math.sin(φ2));
  return { lat: φ2 * R2D, lon: ((λ2 * R2D + 540) % 360) - 180 };
}

/** Wrap an angle in degrees to (-180, 180]. */
export function wrap180(deg: number): number {
  let d = ((deg % 360) + 360) % 360;
  if (d > 180) d -= 360;
  return d;
}
