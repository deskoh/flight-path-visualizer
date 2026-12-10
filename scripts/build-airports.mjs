// Builds src/data/airports.json from the mwgg/Airports dataset (MIT licence).
// Usage: node scripts/build-airports.mjs <path-to-mwgg-airports.json>
//   (download: https://raw.githubusercontent.com/mwgg/Airports/master/airports.json)
// Output: compact array of [iata, name, city, country, lat, lon, tz].
import { readFileSync, writeFileSync } from 'node:fs';

const src = process.argv[2];
if (!src) {
  console.error('usage: node scripts/build-airports.mjs <mwgg-airports.json>');
  process.exit(1);
}
const raw = JSON.parse(readFileSync(src, 'utf8'));
const byIata = new Map();
for (const a of Object.values(raw)) {
  const iata = (a.iata || '').trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(iata) || !a.tz || !Number.isFinite(a.lat) || !Number.isFinite(a.lon)) continue;
  // Validate the IANA zone so the app never receives one it cannot use.
  try { new Intl.DateTimeFormat('en', { timeZone: a.tz }); } catch { continue; }
  if (byIata.has(iata)) continue; // keep the first entry for duplicate codes
  byIata.set(iata, [
    iata,
    a.name,
    a.city || '',
    a.country || '',
    Math.round(a.lat * 1e4) / 1e4,
    Math.round(a.lon * 1e4) / 1e4,
    a.tz,
  ]);
}
const out = [...byIata.values()].sort((x, y) => x[0].localeCompare(y[0]));
writeFileSync(new URL('../src/data/airports.json', import.meta.url), JSON.stringify(out));
console.log(`wrote ${out.length} airports`);
