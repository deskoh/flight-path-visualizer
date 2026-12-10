import { geoMercator, geoOrthographic, type GeoProjection } from 'd3-geo';
import { destination, type LatLon } from '../geo/greatCircle';
import type { Flight } from '../model/flight';

/** Map height for a given width: taller on phones so the route has room for labels. */
export function mapHeight(width: number): number {
  return Math.round(width * (width < 560 ? 0.72 : 0.56));
}

export interface MapProjection {
  projection: GeoProjection;
  kind: 'mercator' | 'globe';
}

export function routeCoords(flight: Flight, every = 5): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < flight.samples.length; i += every) out.push([flight.samples[i].lon, flight.samples[i].lat]);
  const last = flight.samples[flight.samples.length - 1];
  out.push([last.lon, last.lat]);
  return out;
}

/**
 * Mercator centred on the route for most flights; an orthographic globe for polar or
 * very long routes where Mercator would distort badly.
 */
export function makeProjection(flight: Flight, W: number, H: number): MapProjection {
  const pad = Math.max(40, Math.min(70, W * 0.09));
  // Mercator scale that still shows about 30° of longitude, so short hops keep context.
  const maxMercatorScale = W / ((30 * Math.PI) / 180);
  const coords = routeCoords(flight);
  const maxLat = Math.max(...coords.map((c) => Math.abs(c[1])));
  const arcDeg = (flight.distanceKm / 6371.0088) * (180 / Math.PI);
  const mid = flight.at(flight.durationMin / 2);
  const route = { type: 'LineString' as const, coordinates: coords };
  const extent: [[number, number], [number, number]] = [
    [pad, pad + 10],
    [W - pad, H - pad],
  ];

  if (maxLat > 66 || arcDeg > 140) {
    const projection = geoOrthographic().rotate([-mid.lon, -mid.lat]).clipAngle(90).precision(0.3).fitExtent(extent, route);
    // Never zoom out past the whole globe.
    const maxR = Math.min(W, H) / 2 - 12;
    if (projection.scale() < maxR) projection.scale(maxR).translate([W / 2, H / 2]);
    return { projection, kind: 'globe' };
  }

  const projection = geoMercator().rotate([-mid.lon, 0]).precision(0.3).fitExtent(extent, route);
  if (projection.scale() > maxMercatorScale) {
    projection.scale(maxMercatorScale);
    const p = projection([mid.lon, mid.lat])!;
    const [tx, ty] = projection.translate();
    projection.translate([tx + W / 2 - p[0], ty + H / 2 - p[1]]);
  }
  return { projection, kind: 'mercator' };
}

/** On-screen angle (radians, 0 = +x) of a compass bearing at point p. */
export function screenAngle(projection: GeoProjection, p: LatLon, bearingDeg: number): number | null {
  const a = projection([p.lon, p.lat]);
  const b = projection([destination(p, bearingDeg, 0.3).lon, destination(p, bearingDeg, 0.3).lat]);
  if (!a || !b) return null;
  return Math.atan2(b[1] - a[1], b[0] - a[0]);
}
