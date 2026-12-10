import { useEffect, useRef, useState } from 'preact/hooks';
import { DateTime } from 'luxon';
import type { SunSide } from '../../model/types';
import { approxHours, formatDuration, formatInZone } from '../../time/tz';
import { FlightMap } from '../components/FlightMap';
import { SIDE_LABEL, SunTimeline } from '../components/SunTimeline';
import { airports, legs, legsLoaded, navigate, removeLeg } from '../state';
import { useComputedLeg } from '../useFlight';
import { NotFound } from './LegForm';

const PLAY_SECONDS = 14;

export function LegDetail({ id }: { id: string }) {
  const leg = legs.value.find((l) => l.id === id);
  const c = useComputedLeg(leg, airports.value);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const raf = useRef(0);

  useEffect(() => {
    if (!playing || !c) return;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setT((prev) => {
        const next = prev + (dt / PLAY_SECONDS) * c.flight.durationMin;
        if (next >= c.flight.durationMin) {
          setPlaying(false);
          return c.flight.durationMin;
        }
        return next;
      });
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [playing, c]);

  if (!leg) return legsLoaded.value ? <NotFound /> : null;
  if (!c) {
    return (
      <div class="card empty">
        <p>This flight's details don't add up (unknown airport or arrival before departure).</p>
        <a class="btn primary" href={`#/leg/${encodeURIComponent(leg.id)}/edit`}>
          Fix it
        </a>
      </div>
    );
  }

  const { flight, analysis } = c;
  const s = flight.at(t);
  const sideRows = (['left', 'right', 'ahead', 'behind', 'overhead', 'down'] as SunSide[]).filter((k) => analysis.minutes[k] >= 1);

  return (
    <>
      <header class="page-head">
        <a class="btn ghost" href="#/">
          ← Flights
        </a>
        <div class="head-actions">
          <a class="btn ghost" href={`#/leg/${encodeURIComponent(leg.id)}/edit`}>
            Edit
          </a>
          <button
            class="btn ghost danger"
            onClick={async () => {
              await removeLeg(leg);
              navigate('#/');
            }}
          >
            Delete
          </button>
        </div>
      </header>

      <section class="card">
        <div class="route-title">
          <h1>
            {flight.from.iata} → {flight.to.iata}
          </h1>
          {leg.flightNo && <span class="muted">{leg.flightNo}</span>}
        </div>
        <p class="muted small">
          {flight.from.city || flight.from.name} → {flight.to.city || flight.to.name} ·{' '}
          {DateTime.fromISO(leg.depLocal).toFormat('ccc d LLL yyyy, HH:mm')} → {DateTime.fromISO(leg.arrLocal).toFormat('ccc d LLL, HH:mm')} ·{' '}
          {formatDuration(flight.durationMin)} · {Math.round(flight.distanceKm).toLocaleString()} km
        </p>
        {leg.notes && <p class="small">{leg.notes}</p>}

        <div class="sunny">
          <p class="eyebrow">☀ Which side of the cabin gets the sun</p>
          {analysis.best && !analysis.mixed ? (
            <>
              <p class="hero">{analysis.best === 'right' ? 'Right' : 'Left'}</p>
              <p class="hero-sub">for about {approxHours(analysis.bestMinutes)} of this flight</p>
            </>
          ) : analysis.best ? (
            <>
              <p class="hero">Both</p>
              <p class="hero-sub">
                left for about {approxHours(analysis.minutes.left)}, right for about {approxHours(analysis.minutes.right)}
              </p>
            </>
          ) : (
            <>
              <p class="hero">Neither</p>
              <p class="hero-sub">{analysis.headline}</p>
            </>
          )}
        </div>

        <FlightMap flight={flight} analysis={analysis} t={t} />

        <div class="legend" aria-label="Legend">
          <span>
            <i class="sw right" /> Sun on right
          </span>
          <span>
            <i class="sw left" /> Sun on left
          </span>
          <span>
            <i class="sw base" /> Sun ahead, behind, overhead or down
          </span>
          <span>
            <i class="sw night" /> Night (shaded for the time shown)
          </span>
        </div>

        <div class="player">
          <button class="btn primary round" aria-label={playing ? 'Pause' : 'Play'} onClick={() => {
            if (!playing && t >= flight.durationMin) setT(0);
            setPlaying(!playing);
          }}>
            {playing ? '❚❚' : '▶'}
          </button>
          <input
            type="range"
            min="0"
            max={flight.durationMin}
            step="1"
            value={t}
            aria-label="Time since departure"
            onInput={(e) => {
              setPlaying(false);
              setT(Number((e.currentTarget as HTMLInputElement).value));
            }}
          />
        </div>
        <p class="now small">
          <strong>
            +{Math.floor(s.t / 60)}h {String(Math.round(s.t % 60)).padStart(2, '0')}m
          </strong>{' '}
          · {formatInZone(s.utc, flight.from.tz, 'HH:mm')} {flight.from.iata} time · {formatInZone(s.utc, flight.to.tz, 'HH:mm')} {flight.to.iata} time ·
          sun {s.elevation.toFixed(0)}° · <span class={`side-text ${s.side}`}>{SIDE_LABEL[s.side]}</span>
        </p>

        <h2 class="section-title">Sun height through the flight</h2>
        <SunTimeline flight={flight} analysis={analysis} t={t} onScrub={(v) => (setPlaying(false), setT(v))} />
      </section>

      <section class="card">
        <h2 class="section-title">Sunrise and sunset</h2>
        {analysis.events.length === 0 ? (
          <p class="muted">No sunrise or sunset during this flight.</p>
        ) : (
          <table class="table">
            <thead>
              <tr>
                <th>Event</th>
                <th>After departure</th>
                <th>{flight.from.iata} time</th>
                <th>{flight.to.iata} time</th>
                <th>Sun</th>
              </tr>
            </thead>
            <tbody>
              {analysis.events.map((e, i) => {
                const utc = flight.depUtc + e.t * 60000;
                return (
                  <tr key={i}>
                    <td>{e.type === 'sunrise' ? 'Sunrise' : 'Sunset'}</td>
                    <td>+{formatDuration(e.t)}</td>
                    <td>{formatInZone(utc, flight.from.tz, 'HH:mm')}</td>
                    <td>{formatInZone(utc, flight.to.tz, 'HH:mm')}</td>
                    <td>{e.side}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        <h2 class="section-title">Time by sun position</h2>
        <table class="table">
          <tbody>
            {sideRows.map((k) => (
              <tr key={k}>
                <td>
                  <i class={`sw ${k === 'left' || k === 'right' ? k : k === 'down' ? 'night' : 'base'}`} /> {SIDE_LABEL[k]}
                </td>
                <td>{formatDuration(analysis.minutes[k])}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p class="muted small">
          Assumes a great-circle route at constant speed, gate to gate, at {flight.options.altitudeFt.toLocaleString()} ft. Sun within{' '}
          {flight.options.noseTailDeg}° of the nose or tail, or higher than {flight.options.maxSideElevation}°, counts as neither side. Real routes and
          times vary, so treat times as ±30 min.
        </p>
      </section>
    </>
  );
}
