# Sun Side — flight path & sun visualizer

An installable, fully offline web app (PWA). Add your upcoming flights by airport code and local
departure/arrival time, and see:

- the **great-circle route** on a map (Mercator, or a globe for polar/very long routes)
- the **day/night terminator** and twilight bands, animated as you scrub through the flight
- where **sunrise and sunset** happen along the route
- **which side of the cabin gets the sun**, and for how long

Flights are stored on the device (IndexedDB). There are no accounts, no servers and no network
calls after install. Use **Export backup / Import** to move flights between devices.

## Develop

```bash
npm install
npm run dev          # http://localhost:5173
npm test             # unit tests (maths, time zones, validation, storage)
npm run build        # type-check + production build with service worker → dist/
npm run test:e2e     # builds must exist; loads the app, goes offline, adds/edits/deletes legs
```

`dist/` is a static site (relative paths), so it can be hosted anywhere.
The service worker only runs from `https://` or `localhost`.

## Deploy

`.github/workflows/deploy.yml` runs the unit tests and build on every push, and publishes `dist/`
to GitHub Pages from the default branch. One-time setup: **Settings → Pages → Build and deployment →
Source: GitHub Actions**. (Pages on a private repository needs a paid GitHub plan.)

## How it works

| Piece | Method | Code |
|---|---|---|
| Airports | 7,918 IATA airports with IANA time zone, from [mwgg/Airports](https://github.com/mwgg/Airports) (MIT). Rebuild with `npm run airports <airports.json>` | `scripts/build-airports.mjs` |
| Local → UTC | Luxon with the airport's time zone; warns on DST gaps/overlaps | `src/time/tz.ts` |
| Route | Spherical interpolation between the airports, constant speed, sampled every minute | `src/geo/greatCircle.ts`, `src/model/flight.ts` |
| Sun | NOAA solar equations → subsolar point → elevation/azimuth at the aircraft | `src/astro/sun.ts` |
| Side | Sun azimuth minus aircraft heading: positive = right, negative = left | `src/model/flight.ts` |
| Sunrise/sunset | Crossings of the visible horizon at cruise (−0.83° − horizon dip), refined by bisection | `src/model/analysis.ts` |
| Map | d3-geo with Natural Earth 1:110m land (~50 KB, bundled), night = 90° circle around the anti-solar point | `src/ui/components/FlightMap.tsx` |

### Assumptions

- Great-circle path at constant ground speed, gate to gate. Real routes (winds, airways, taxi,
  climb) differ, so treat times as ±30 min.
- Cruise altitude 35,000 ft, used for horizon dip (the sun rises earlier and sets later at altitude).
- Sun within 15° of the nose or tail, or higher than 70°, counts as neither side.
- The answer is the side with the most sun minutes. If the other side also gets at least 45 min and
  40% as much, it reports “Both”.

### Colours

Left (blue) and right (orange) come from a palette checked for colour-blind separation in light
and dark mode. Colour is never the only cue: the legend, labels and tables name the side too.
