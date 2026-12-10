import { useMemo, useState } from 'preact/hooks';
import { newId, normalizeInput, validateLeg, type LegInput } from '../../model/legs';
import type { Leg } from '../../model/types';
import { formatDuration } from '../../time/tz';
import { AirportInput } from '../components/AirportInput';
import { airports, legs, legsLoaded, navigate, saveLeg } from '../state';

const empty: LegInput = { from: '', to: '', depLocal: '', arrLocal: '', flightNo: '', notes: '' };

export function LegForm({ id }: { id?: string }) {
  // Wait for stored flights so the editor starts from the saved values (state is set once, on mount).
  if (id && !legsLoaded.value) return <p class="muted pad">Loading…</p>;
  return <LegFormInner key={id ?? 'new'} id={id} />;
}

function LegFormInner({ id }: { id?: string }) {
  const ap = airports.value!;
  const existing = id ? legs.value.find((l) => l.id === id) : undefined;
  const [input, setInput] = useState<LegInput>(existing ?? empty);
  const [touched, setTouched] = useState(false);

  const v = useMemo(() => validateLeg(input, ap), [input, ap]);
  const set = (k: keyof LegInput) => (val: string) => setInput((s) => ({ ...s, [k]: val }));
  const ok = Object.keys(v.errors).length === 0 && !!v.resolved;

  if (id && !existing) return <NotFound />;

  const submit = async (e: Event) => {
    e.preventDefault();
    setTouched(true);
    if (!ok) return;
    const now = Date.now();
    const leg: Leg = {
      ...(existing ?? { id: newId(), createdAt: now }),
      ...normalizeInput(input),
      updatedAt: now,
    } as Leg;
    await saveLeg(leg);
    navigate(`#/leg/${encodeURIComponent(leg.id)}`);
  };

  // Show field errors once the user has filled the field or tried to save.
  const err = (k: keyof LegInput) => (touched || input[k] ? v.errors[k] : undefined);

  return (
    <form class="card form" onSubmit={submit} noValidate>
      <header class="page-head">
        <a class="btn ghost" href={existing ? `#/leg/${encodeURIComponent(existing.id)}` : '#/'}>
          ← Back
        </a>
        <h1>{existing ? 'Edit flight' : 'Add flight'}</h1>
      </header>

      <div class="grid2">
        <AirportInput id="from" label="From" value={input.from} error={err('from')} onChange={set('from')} />
        <AirportInput id="to" label="To" value={input.to} error={err('to')} onChange={set('to')} />
        <div class="field">
          <label for="dep">Departure (local time at origin)</label>
          <input id="dep" type="datetime-local" value={input.depLocal} onInput={(e) => set('depLocal')((e.currentTarget as HTMLInputElement).value)} aria-invalid={!!err('depLocal')} />
          {err('depLocal') && <p class="error small">{err('depLocal')}</p>}
        </div>
        <div class="field">
          <label for="arr">Arrival (local time at destination)</label>
          <input id="arr" type="datetime-local" value={input.arrLocal} onInput={(e) => set('arrLocal')((e.currentTarget as HTMLInputElement).value)} aria-invalid={!!err('arrLocal')} />
          {err('arrLocal') && <p class="error small">{err('arrLocal')}</p>}
        </div>
        <div class="field">
          <label for="fno">Flight number (optional)</label>
          <input id="fno" value={input.flightNo ?? ''} placeholder="e.g. QF27" onInput={(e) => set('flightNo')((e.currentTarget as HTMLInputElement).value)} />
        </div>
        <div class="field">
          <label for="notes">Notes (optional)</label>
          <input id="notes" value={input.notes ?? ''} placeholder="Seat, booking ref…" onInput={(e) => set('notes')((e.currentTarget as HTMLInputElement).value)} />
        </div>
      </div>

      {v.resolved && (
        <p class="muted small">
          {formatDuration(v.resolved.durationMin)} · {Math.round(v.resolved.distanceKm).toLocaleString()} km great-circle ·{' '}
          {Math.round(v.resolved.distanceKm / (v.resolved.durationMin / 60))} km/h average
        </p>
      )}
      {v.warnings.map((w) => (
        <p class="warn small" key={w}>
          ⚠ {w}
        </p>
      ))}

      <div class="form-actions">
        <button class="btn primary" type="submit" disabled={touched && !ok}>
          {existing ? 'Save changes' : 'Add flight'}
        </button>
      </div>
    </form>
  );
}

export function NotFound() {
  return (
    <div class="card empty">
      <p>That flight no longer exists.</p>
      <a class="btn" href="#/">
        Back to my flights
      </a>
    </div>
  );
}
