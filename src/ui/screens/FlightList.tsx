import { useRef, useState } from 'preact/hooks';
import { DateTime } from 'luxon';
import { resolveLeg } from '../../model/legs';
import type { Leg } from '../../model/types';
import { exportLegs, importLegs } from '../../store/legs';
import { formatDuration } from '../../time/tz';
import { SideBadge } from '../components/SideBadge';
import { computeLeg } from '../useFlight';
import { airports, legs, legsLoaded, navigate, reloadLegs, removeLeg, showToast } from '../state';

function LegCard({ leg }: { leg: Leg }) {
  const ap = airports.value!;
  const c = computeLeg(leg, ap);
  const from = ap.get(leg.from);
  const to = ap.get(leg.to);
  const dep = DateTime.fromISO(leg.depLocal);
  const arr = DateTime.fromISO(leg.arrLocal);
  return (
    <li class="card leg">
      <a class="leg-main" href={`#/leg/${encodeURIComponent(leg.id)}`}>
        <div class="leg-route">
          <strong>{leg.from}</strong>
          <span class="arrow" aria-hidden="true">→</span>
          <strong>{leg.to}</strong>
          {leg.flightNo && <span class="muted small"> · {leg.flightNo}</span>}
        </div>
        <div class="muted small">
          {from?.city || from?.name} → {to?.city || to?.name}
        </div>
        <div class="small">
          {dep.toFormat('ccc d LLL yyyy · HH:mm')} → {arr.toFormat('HH:mm')}
          {arr.startOf('day').diff(dep.startOf('day'), 'days').days !== 0 &&
            ` (${arr.toFormat('d LLL')})`}
          {c && <span class="muted"> · {formatDuration(c.flight.durationMin)}</span>}
        </div>
        <div>{c ? <SideBadge analysis={c.analysis} /> : <span class="badge warn">Check this leg</span>}</div>
      </a>
      <div class="leg-actions">
        <a class="btn ghost" href={`#/leg/${encodeURIComponent(leg.id)}/edit`} aria-label={`Edit ${leg.from} to ${leg.to}`}>
          Edit
        </a>
        <button class="btn ghost danger" onClick={() => void removeLeg(leg)} aria-label={`Delete ${leg.from} to ${leg.to}`}>
          Delete
        </button>
      </div>
    </li>
  );
}

export function FlightList() {
  const ap = airports.value!;
  const fileRef = useRef<HTMLInputElement>(null);
  const [showPast, setShowPast] = useState(false);
  const now = Date.now();

  const withTime = legs.value.map((leg) => ({ leg, dep: resolveLeg(leg, ap)?.depUtc ?? Number.POSITIVE_INFINITY }));
  withTime.sort((a, b) => a.dep - b.dep);
  const upcoming = withTime.filter((x) => x.dep >= now - 30 * 60000).map((x) => x.leg);
  const past = withTime.filter((x) => x.dep < now - 30 * 60000).map((x) => x.leg).reverse();

  const doExport = async () => {
    const data = await exportLegs();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `flights-${DateTime.now().toFormat('yyyy-LL-dd')}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const doImport = async (file: File) => {
    try {
      const res = await importLegs(JSON.parse(await file.text()));
      await reloadLegs();
      showToast({ message: `Imported ${res.imported} flight${res.imported === 1 ? '' : 's'}${res.skipped ? `, skipped ${res.skipped}` : ''}.` });
    } catch (e) {
      showToast({ message: `Import failed: ${(e as Error).message}` });
    }
  };

  return (
    <>
      <header class="page-head">
        <h1>My flights</h1>
        <a class="btn primary" href="#/leg/new">
          + Add flight
        </a>
      </header>

      {legsLoaded.value && legs.value.length === 0 && (
        <div class="card empty">
          <p>
            <strong>No flights yet.</strong>
          </p>
          <p class="muted">Add a flight to see its great-circle route, where the sun rises and sets, and which side of the cabin gets the sun.</p>
          <button class="btn primary" onClick={() => navigate('#/leg/new')}>
            Add your first flight
          </button>
        </div>
      )}

      {upcoming.length > 0 && (
        <section>
          <h2 class="section-title">Upcoming</h2>
          <ul class="legs">
            {upcoming.map((l) => (
              <LegCard key={l.id} leg={l} />
            ))}
          </ul>
        </section>
      )}
      {legsLoaded.value && legs.value.length > 0 && upcoming.length === 0 && <p class="muted pad">No upcoming flights.</p>}

      {past.length > 0 && (
        <section>
          <button class="section-title toggle" aria-expanded={showPast} onClick={() => setShowPast(!showPast)}>
            {showPast ? '▾' : '▸'} Past ({past.length})
          </button>
          {showPast && (
            <ul class="legs">
              {past.map((l) => (
                <LegCard key={l.id} leg={l} />
              ))}
            </ul>
          )}
        </section>
      )}

      <footer class="list-foot">
        <button class="btn ghost" onClick={() => void doExport()} disabled={legs.value.length === 0}>
          Export backup
        </button>
        <button class="btn ghost" onClick={() => fileRef.current?.click()}>
          Import
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const f = (e.currentTarget as HTMLInputElement).files?.[0];
            if (f) void doImport(f);
            (e.currentTarget as HTMLInputElement).value = '';
          }}
        />
        <p class="muted small">Flights are stored only on this device.</p>
      </footer>
    </>
  );
}
