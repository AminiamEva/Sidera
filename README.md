# Sidera

A minimal interactive star chart of the sky directly above you.

<https://sidera.aminiam.com>

Sidera draws a zenith-centred azimuthal equidistant chart of the real sky for a
chosen place and time: stars to a configurable limiting magnitude, the 88
constellations with traditional line figures and Latin names, the Sun and Moon
(with phase), and Mercury through Neptune. Everything is computed in the browser
from a static build. There is no backend, account, analytics, paid service or
third-party runtime request.

## Using it

- **Location** — automatic on first open (saved for later visits), or enter a
  latitude, longitude and elevation, or search the built-in city list. A manual
  location is never overwritten by a late geolocation result.
- **Time** — real time by default, with pause/live, a local date-time picker, a
  time-zone selector and simulation rates from −1000× to 1000×. UTC is the
  internal instant; changing location or time zone never shifts it.
- **Display** — constellation lines and names, star names, solar-system bodies,
  ecliptic, celestial equator, horizontal and equatorial grids, limiting
  magnitude and language (English / 简体中文).
- **Chart** — drag to pan, wheel or pinch to zoom, two-finger twist or
  Shift-drag to rotate, click an object for details, double-click or `R` to
  reset. Keyboard: arrows pan, `+`/`-` zoom, `[`/`]` rotate.

North is up, east is left, south is down and west is right, as on a chart held
overhead. Only the visible hemisphere is drawn.

## Accuracy and limits

- Star coordinates are J2000 from HYG v4.1. Precession and nutation to the
  observation date come from Astronomy Engine. Proper motion is not applied
  beyond the catalogue epoch, and no atmospheric refraction is modelled, so
  objects near the horizon appear slightly lower than in reality.
- Solar-system positions are topocentric apparent positions computed with
  Astronomy Engine (VSOP87/DE-derived models). They are suitable for casual sky
  orientation, not for navigation, occultation timing or professional
  astrometry.
- Stars are complete to magnitude 7.5, far below what a light-polluted sky
  shows. Deep-sky objects, satellites, comets, asteroids, the Milky Way and
  atmospheric effects are not drawn.
- The Moon phase is drawn geometrically from the Sun–Moon geometry; it is not a
  photographic texture.
- Constellation lines follow the traditional figures from d3-celestial and are
  not official IAU boundaries.
- Time-zone conversion uses the browser's `Intl` database. Historical dates can
  differ from published local civil time before standard time zones existed.

See [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md) for data provenance and
licenses. Original application code is unlicensed (all rights reserved); no
license is granted for it.

## Development

Requires Node.js 22.12 or newer. The repository intentionally does not commit
`public/data/` or `dist/`; the star catalogue is prepared from pinned sources.

```bash
npm ci
npm run data        # download, verify and prepare the star/constellation data
npm run dev         # local Vite server (optional)
npm run typecheck
npm test            # unit tests (Vitest)
npm run build
npm run test:e2e    # Playwright, serves dist under /Sidera/
```

`npm run data` verifies SHA-256 digests of the pinned HYG and d3-celestial
files. `public/cities.json` is committed because GeoNames publishes rolling
dumps; `scripts/build-cities.mjs` documents how it was generated.

## Continuous integration and deployment

`.github/workflows/ci.yml` runs on every pull request and on `main`, and can be
started manually. It calls the reusable `verify.yml` workflow (data
preparation, typecheck, unit tests, build, Chromium/Firefox/WebKit Playwright
tests with screenshots) and, on `main` only, deploys the `dist/` artifact to
GitHub Pages with the official Pages actions. Concurrency cancels superseded
pull-request runs but never a deployment in progress. Permissions are limited
to `contents: read` for verification and `pages: write` / `id-token: write` for
deployment.

The custom domain is declared by `public/CNAME` (`sidera.aminiam.com`) and
configured on the repository's Pages settings; HTTPS is provided by GitHub.

## Privacy

Location coordinates, preferences and language are stored only in this browser's
`localStorage`. Nothing is transmitted. Geolocation is requested only when you
first open the chart or press "Use my location"; the city list is served from
the same static site.

## Data

- HYG Database v4.1 — CC BY-SA 4.0 — <https://github.com/astronexus/HYG-Database>
- d3-celestial constellation figures and names — BSD-3-Clause —
  <https://github.com/ofrohn/d3-celestial>
- Astronomy Engine 2.1.19 — MIT — <https://github.com/cosinekitty/astronomy>
- GeoNames — CC BY 4.0 — <https://www.geonames.org/>
