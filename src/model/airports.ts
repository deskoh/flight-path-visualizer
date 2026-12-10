import type { Airport } from './types';

type Row = [string, string, string, string, number, number, string];

export class AirportIndex {
  readonly byIata = new Map<string, Airport>();
  readonly all: Airport[];

  constructor(rows: Row[]) {
    this.all = rows.map(([iata, name, city, country, lat, lon, tz]) => ({ iata, name, city, country, lat, lon, tz }));
    for (const a of this.all) this.byIata.set(a.iata, a);
  }

  get(iata: string | undefined): Airport | undefined {
    return iata ? this.byIata.get(iata.trim().toUpperCase()) : undefined;
  }

  /** Ranked search: exact code, code prefix, city prefix, then city/name substring. */
  search(query: string, limit = 8): Airport[] {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const scored: [number, Airport][] = [];
    for (const a of this.all) {
      const code = a.iata.toLowerCase();
      const city = a.city.toLowerCase();
      const name = a.name.toLowerCase();
      let score = -1;
      if (code === q) score = 0;
      else if (code.startsWith(q)) score = 1;
      else if (city.startsWith(q)) score = 2;
      else if (city.includes(q) || name.includes(q)) score = 3;
      if (score >= 0) {
        // Prefer "International" airports within the same rank.
        if (!/international|intl/.test(name)) score += 0.5;
        scored.push([score, a]);
      }
    }
    scored.sort((x, y) => x[0] - y[0] || x[1].iata.localeCompare(y[1].iata));
    return scored.slice(0, limit).map((s) => s[1]);
  }
}

let cached: Promise<AirportIndex> | undefined;
/** Loads the bundled airport table (a separate chunk, precached for offline use). */
export function loadAirports(): Promise<AirportIndex> {
  cached ??= import('../data/airports.json').then((m) => new AirportIndex(m.default as Row[]));
  return cached;
}
