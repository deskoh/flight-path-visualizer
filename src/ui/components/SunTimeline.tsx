import { useMemo, useRef, useState } from 'preact/hooks';
import type { Analysis } from '../../model/analysis';
import type { Flight } from '../../model/flight';
import type { SunSide } from '../../model/types';
import { formatInZone } from '../../time/tz';
import { useWidth } from '../useWidth';

const H = 150;
const M = { top: 12, right: 12, bottom: 26, left: 40 };
const EL_MIN = -30;
const EL_MAX = 90;

export const SIDE_LABEL: Record<SunSide, string> = {
  left: 'Left side',
  right: 'Right side',
  ahead: 'Ahead',
  behind: 'Behind',
  overhead: 'Overhead',
  down: 'Below horizon',
};

interface Props {
  flight: Flight;
  analysis: Analysis;
  t: number;
  onScrub: (t: number) => void;
}

/** Sun elevation over the flight, with the band under it coloured by which side the sun is on. */
export function SunTimeline({ flight, analysis, t, onScrub }: Props) {
  const ref = useRef<SVGSVGElement>(null);
  const [wrapRef, W] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const iw = W - M.left - M.right;
  const ih = H - M.top - M.bottom;
  const x = (min: number) => M.left + (min / flight.durationMin) * iw;
  const y = (el: number) => M.top + ((EL_MAX - Math.max(EL_MIN, Math.min(EL_MAX, el))) / (EL_MAX - EL_MIN)) * ih;

  const line = useMemo(() => {
    const step = Math.max(1, Math.floor(flight.samples.length / 400));
    return flight.samples
      .filter((_, i) => i % step === 0 || i === flight.samples.length - 1)
      .map((s, i) => `${i ? 'L' : 'M'}${x(s.t).toFixed(1)},${y(s.elevation).toFixed(1)}`)
      .join('');
  }, [flight, W]);

  const hours = flight.durationMin / 60;
  const hourStep = [1, 2, 3, 4, 6].find((s) => (hours / s) * 44 < iw) ?? 6;
  const ticks: number[] = [];
  for (let h = 0; h * 60 <= flight.durationMin; h += hourStep) ticks.push(h);

  const toT = (clientX: number) => {
    const r = ref.current!.getBoundingClientRect();
    const px = ((clientX - r.left) / r.width) * W;
    return Math.max(0, Math.min(flight.durationMin, ((px - M.left) / iw) * flight.durationMin));
  };

  const hs = hover !== null ? flight.at(hover) : null;

  return (
    <div class="timeline" ref={wrapRef}>
      <svg
        ref={ref}
        width={W}
        height={H}
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Sun elevation during the flight, coloured by which side of the cabin the sun is on"
        onPointerDown={(e) => {
          (e.currentTarget as Element).setPointerCapture(e.pointerId);
          onScrub(toT(e.clientX));
        }}
        onPointerMove={(e) => {
          setHover(toT(e.clientX));
          if (e.buttons) onScrub(toT(e.clientX));
        }}
        onPointerLeave={() => setHover(null)}
      >
        {[0, 30, 60, 90].map((el) => (
          <g key={el} class="grid">
            <line x1={M.left} x2={W - M.right} y1={y(el)} y2={y(el)} />
            <text x={M.left - 6} y={y(el) + 4} text-anchor="end">
              {el}°
            </text>
          </g>
        ))}
        <line class="horizon" x1={M.left} x2={W - M.right} y1={y(flight.threshold)} y2={y(flight.threshold)} />
        <text class="axis-note" x={W - M.right - 4} y={y(flight.threshold) - 5} text-anchor="end">
          horizon at cruise
        </text>

        {/* Side band along the bottom, with 2px gaps between segments. */}
        {analysis.segments.map((s, i) => (
          <rect
            key={i}
            class={`band ${s.side}`}
            x={x(s.start) + (i ? 1 : 0)}
            y={H - M.bottom - 8}
            width={Math.max(0, x(s.end) - x(s.start) - (i ? 1 : 0) - (i < analysis.segments.length - 1 ? 1 : 0))}
            height="8"
            rx="2"
          />
        ))}

        <path class="elev" d={line} />

        {analysis.events.map((e, i) => (
          <circle key={i} class="event-dot" cx={x(e.t)} cy={y(flight.threshold)} r="4" />
        ))}

        {ticks.map((h) => (
          <text key={h} class="tick" x={x(h * 60)} y={H - 6} text-anchor={h === 0 ? 'start' : x(h * 60) > W - 24 ? 'end' : 'middle'}>
            {h === 0 ? 'dep' : `+${h}h`}
          </text>
        ))}

        {hs && (
          <line class="crosshair" x1={x(hs.t)} x2={x(hs.t)} y1={M.top} y2={H - M.bottom} />
        )}
        <line class="cursor" x1={x(t)} x2={x(t)} y1={M.top - 4} y2={H - M.bottom} />
      </svg>
      {hs && (
        <div class="tip" style={{ left: `${(x(hs.t) / W) * 100}%` }}>
          <strong>+{Math.floor(hs.t / 60)}h {String(Math.round(hs.t % 60)).padStart(2, '0')}m</strong>
          <span>
            {formatInZone(hs.utc, flight.from.tz)} {flight.from.iata} · {formatInZone(hs.utc, flight.to.tz)} {flight.to.iata}
          </span>
          <span>
            Sun {hs.elevation.toFixed(0)}° · {SIDE_LABEL[hs.side]}
          </span>
        </div>
      )}
    </div>
  );
}
