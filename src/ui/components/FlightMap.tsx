import { useMemo } from 'preact/hooks';
import { geoCircle, geoGraticule10, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import landTopo from 'world-atlas/land-110m.json';
import { sunState } from '../../astro/sun';
import type { Analysis } from '../../model/analysis';
import type { Flight, Sample } from '../../model/flight';
import { makeProjection, mapHeight, screenAngle } from '../../render/projection';
import { useWidth } from '../useWidth';
import { formatOffset } from '../../time/tz';

const topo = landTopo as unknown as Topology<{ land: GeometryCollection }>;
const land = feature(topo, topo.objects.land);
const graticule = geoGraticule10();
// Night = sun below the horizon; deeper bands for civil, nautical and astronomical twilight.
const NIGHT_BANDS = [90, 84, 78, 72];

const PLANE =
  'M12 0 C12 -1 10.5 -1.5 9 -1.5 L3 -1.5 L-2.5 -10 L-5 -10 L-1.5 -1.5 L-7 -1.5 L-9.5 -5 L-11.5 -5 L-10 0 L-11.5 5 L-9.5 5 L-7 1.5 L-1.5 1.5 L-5 10 L-2.5 10 L3 1.5 L9 1.5 C10.5 1.5 12 1 12 0 Z';

interface Props {
  flight: Flight;
  analysis: Analysis;
  t: number;
}

function lineOf(samples: Sample[], start: number, end: number) {
  const coords: [number, number][] = [];
  for (const s of samples) if (s.t >= start && s.t <= end) coords.push([s.lon, s.lat]);
  return { type: 'LineString' as const, coordinates: coords };
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

export function FlightMap(props: Props) {
  const [ref, width] = useWidth<HTMLDivElement>();
  return (
    <div ref={ref} class="map-wrap">
      {width > 0 && <MapSvg {...props} W={width} H={mapHeight(width)} />}
    </div>
  );
}

function MapSvg({ flight, analysis, t, W, H }: Props & { W: number; H: number }) {
  const MAP_W = W;
  const MAP_H = H;
  const { projection, kind } = useMemo(() => makeProjection(flight, W, H), [flight, W, H]);
  const path = useMemo(() => geoPath(projection), [projection]);

  const staticLayer = useMemo(() => {
    const full = lineOf(flight.samples, 0, flight.durationMin);
    const sides = analysis.segments
      .filter((s) => s.side === 'left' || s.side === 'right')
      .map((s) => ({ side: s.side, d: path(lineOf(flight.samples, s.start, s.end)) ?? '' }));
    // Place each sunrise/sunset label beside the route, trying both sides and a few distances
    // until it clears the airport labels, earlier labels and the map edge.
    const taken: Box[] = [flight.from, flight.to].flatMap((a) => {
      const p = projection([a.lon, a.lat]);
      return p ? [{ x: p[0] - 26, y: p[1] - 34, w: 52, h: 44 }] : [];
    });
    const labels = analysis.events.flatMap((e) => {
      const p = projection([e.lon, e.lat]);
      if (!p) return [];
      const title = e.type === 'sunrise' ? 'Sunrise' : 'Sunset';
      const sub = `${formatOffset(e.t)} · ${e.side}`;
      const w = Math.max(title.length, sub.length) * 7.6 + 8;
      const h = 36;
      const ang = screenAngle(projection, e, flight.at(e.t).heading) ?? 0;
      let best: Box | null = null;
      for (const dist of [30, 52, 78, 110, 150]) {
        // Perpendicular to the route first, then any other direction.
        const dirs = [ang - Math.PI / 2, ang + Math.PI / 2, ...Array.from({ length: 8 }, (_, k) => (k * Math.PI) / 4)];
        for (const n of dirs) {
          const cx = p[0] + Math.cos(n) * (dist + w / 4);
          const cy = p[1] + Math.sin(n) * (dist + h / 4);
          const box = { x: cx - w / 2, y: cy - h / 2, w, h };
          if (box.x < 4 || box.y < 4 || box.x + w > W - 4 || box.y + h > H - 4) continue;
          if (taken.some((b) => overlaps(b, box))) continue;
          best = box;
          break;
        }
        if (best) break;
      }
      best ??= { x: p[0] - w / 2, y: p[1] - h - 10, w, h };
      taken.push(best);
      return [{ p, title, sub, box: best }];
    });
    return { landD: path(land) ?? '', gratD: path(graticule) ?? '', sphereD: path({ type: 'Sphere' }) ?? '', routeD: path(full) ?? '', sides, labels };
  }, [flight, analysis, path, projection, W, H]);

  const s = flight.at(t);
  const sun = sunState(s.utc);
  const anti: [number, number] = [sun.subsolar.lon + 180, -sun.subsolar.lat];
  const night = NIGHT_BANDS.map((r) => path(geoCircle().center(anti).radius(r)()) ?? '');

  const plane = projection([s.lon, s.lat]);
  const heading = screenAngle(projection, s, s.heading) ?? 0;
  const sunDir = screenAngle(projection, s, s.azimuth);
  const sunUp = s.side !== 'down';
  const sunPos = plane && sunDir !== null ? [plane[0] + Math.cos(sunDir) * 52, plane[1] + Math.sin(sunDir) * 52] : null;

  const fromP = projection([flight.from.lon, flight.from.lat]);
  const toP = projection([flight.to.lon, flight.to.lat]);

  return (
    <svg class="map" width={MAP_W} height={MAP_H} viewBox={`0 0 ${MAP_W} ${MAP_H}`} role="img" aria-label={`Map of ${flight.from.iata} to ${flight.to.iata} with the night side shaded`}>
      <defs>
        <clipPath id="map-clip">
          <rect width={MAP_W} height={MAP_H} rx="18" />
        </clipPath>
      </defs>
      <g clip-path="url(#map-clip)">
        <rect class="ocean" width={MAP_W} height={MAP_H} />
        {kind === 'globe' && <path class="sphere" d={staticLayer.sphereD} />}
        <path class="graticule" d={staticLayer.gratD} />
        <path class="land" d={staticLayer.landD} />
        {night.map((d, i) => (
          <path key={i} class="night" d={d} />
        ))}

        <path class="route-base" d={staticLayer.routeD} />
        {staticLayer.sides.map((x, i) => (
          <path key={i} class={`route-side ${x.side}`} d={x.d} />
        ))}

        {staticLayer.labels.map(({ p, title, sub, box }, i) => {
          const cx = box.x + box.w / 2;
          const cy = box.y + box.h / 2;
          return (
            <g key={i} class="event">
              <line class="leader" x1={p[0]} y1={p[1]} x2={Math.max(box.x, Math.min(box.x + box.w, p[0]))} y2={Math.max(box.y, Math.min(box.y + box.h, p[1]))} />
              <circle cx={p[0]} cy={p[1]} r="4.5" />
              <text x={cx} y={cy - 3} text-anchor="middle">
                {title}
              </text>
              <text x={cx} y={cy + 14} text-anchor="middle" class="sub">
                {sub}
              </text>
            </g>
          );
        })}

        {[
          [fromP, flight.from.iata],
          [toP, flight.to.iata],
        ].map(([p, code]) =>
          p ? (
            <g key={code as string} class="airport" transform={`translate(${(p as number[])[0]},${(p as number[])[1]})`}>
              <circle r="7" />
              <text y="-15" text-anchor="middle">
                {code as string}
              </text>
            </g>
          ) : null,
        )}

        {plane && sunPos && (
          <g class={`sun ${sunUp ? '' : 'down'}`}>
            <line x1={plane[0]} y1={plane[1]} x2={sunPos[0]} y2={sunPos[1]} />
            <g transform={`translate(${sunPos[0]},${sunPos[1]})`}>
              {Array.from({ length: 8 }, (_, i) => {
                const a = (i * Math.PI) / 4;
                return <line key={i} class="ray" x1={Math.cos(a) * 12} y1={Math.sin(a) * 12} x2={Math.cos(a) * 16} y2={Math.sin(a) * 16} />;
              })}
              <circle r="8.5" />
            </g>
          </g>
        )}
        {plane && (
          <path class="plane" d={PLANE} transform={`translate(${plane[0]},${plane[1]}) rotate(${(heading * 180) / Math.PI}) scale(1.15)`} />
        )}
      </g>
    </svg>
  );
}
