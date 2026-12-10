import { useMemo, useState } from 'preact/hooks';
import type { Airport } from '../../model/types';
import { airports } from '../state';

interface Props {
  id: string;
  label: string;
  value: string;
  error?: string;
  onChange: (code: string) => void;
}

/** Text field with offline airport suggestions. Stores the IATA code. */
export function AirportInput({ id, label, value, error, onChange }: Props) {
  const ap = airports.value!;
  const [query, setQuery] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const text = query ?? value;
  const results = useMemo(() => (query ? ap.search(query) : []), [query, ap]);
  const selected = ap.get(value);

  const choose = (a: Airport) => {
    onChange(a.iata);
    setQuery(null);
  };

  return (
    <div class="field">
      <label for={id}>{label}</label>
      <div class="combo">
        <input
          id={id}
          value={text}
          autocomplete="off"
          spellcheck={false}
          placeholder="Code or city, e.g. SYD"
          role="combobox"
          aria-expanded={results.length > 0}
          aria-controls={`${id}-list`}
          aria-invalid={!!error}
          onInput={(e) => {
            const v = (e.currentTarget as HTMLInputElement).value;
            setQuery(v);
            setActive(0);
            onChange(v.trim().toUpperCase());
          }}
          onKeyDown={(e) => {
            if (!results.length) return;
            if (e.key === 'ArrowDown') (setActive((active + 1) % results.length), e.preventDefault());
            else if (e.key === 'ArrowUp') (setActive((active - 1 + results.length) % results.length), e.preventDefault());
            else if (e.key === 'Enter') (choose(results[active]), e.preventDefault());
            else if (e.key === 'Escape') setQuery(null);
          }}
          onBlur={() => setTimeout(() => setQuery(null), 150)}
        />
        {results.length > 0 && (
          <ul class="suggest" id={`${id}-list`} role="listbox">
            {results.map((a, i) => (
              <li
                key={a.iata}
                role="option"
                aria-selected={i === active}
                class={i === active ? 'active' : ''}
                onMouseDown={(e) => (e.preventDefault(), choose(a))}
              >
                <strong>{a.iata}</strong> {a.city && `${a.city} · `}
                <span class="muted">{a.name}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {error ? (
        <p class="error small">{error}</p>
      ) : selected ? (
        <p class="muted small">
          {selected.name}, {selected.city} {selected.country} · {selected.tz}
        </p>
      ) : null}
    </div>
  );
}
