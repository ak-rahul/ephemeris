# How Ephemeris works

This is the technical side of Ephemeris: where the data comes from, how positions and passes are worked out, how the globe is drawn, and how the code is laid out. For what the app does from a user's point of view, see [guide.md](guide.md).

---

## Contents

1. [The shape of it](#the-shape-of-it)
2. [Data](#data)
3. [Positions](#positions)
4. [Passes and sightings](#passes-and-sightings)
5. [The Sun, Moon and planets](#the-sun-moon-and-planets)
6. [Close approaches, launches and decay](#close-approaches-launches-and-decay)
7. [Drawing the globe](#drawing-the-globe)
8. [The sky view](#the-sky-view)
9. [State, time and the address](#state-time-and-the-address)
10. [Offline, alerts and installing](#offline-alerts-and-installing)
11. [Security](#security)
12. [Code layout](#code-layout)
13. [Developing](#developing)

---

## The shape of it

Ephemeris is a Next.js app. Its server does little. It fetches public data from CelesTrak (and, when asked, Open-Meteo), caches it, and hands it to the browser from the app's own origin. All the astronomy runs in the browser, mostly in Web Workers:

```
CelesTrak ──► /api/tle ─────────► catalogue in the store ──► propagator worker ──► Swarm ──► globe, lists
          └─► /api/satcat/[id] ─► a satellite's record      sightings worker  ──► Tonight
Open-Meteo ─► /api/clouds ──────► cloud cover per hour       approaches worker ──► close approaches
```

Main stack: Next.js 16 (Turbopack), React 19 with the React Compiler, three.js through React Three Fiber, Zustand for state, satellite.js for SGP4, Tailwind CSS 4 and Radix UI. Tests run on Vitest.

## Data

### Orbital elements

`/api/tle` ([app/api/tle/route.ts](../app/api/tle/route.ts), [lib/catalog/celestrak.ts](../lib/catalog/celestrak.ts)) builds the catalogue from CelesTrak's GP groups, one per category in [lib/catalog/groups.ts](../lib/catalog/groups.ts):

- **Supplemental elements.** For constellations whose operators publish their own (Starlink, OneWeb and others), CelesTrak's supplemental files are merged in. They are fitted from operator ephemerides and are usually better than the public ones. One is used only while it is no more than three days older than the public set.
- **Caching.** CelesTrak updates a few times a day and blocks clients that fetch the same file more often than every two hours. So each file is kept on disk (`EPHEMERIS_CACHE_DIR`, or a folder in the system temp directory) for two hours.
- **Failures.** If a refresh fails, the stale copy is served for up to a week, and CelesTrak is not asked again for ten minutes. An expired catalogue is answered at once, and its refresh finishes after the response.
- **Wire format.** The response is compact: each element set is a fixed-order array ([lib/catalog/wire.ts](../lib/catalog/wire.ts)), not an OMM object with field names. A CDN can share one copy (`s-maxage=7200`).

If a category fails to download, the rest still load. The app says which categories are incomplete.

### Catalogue records

`/api/satcat/[id]` fetches one object's SATCAT record from CelesTrak (type, owner, launch date and site, size, status) when its Data tab or launch row needs it. Records are cached for a day.

### Clouds

`/api/clouds?lat=…&lon=…` asks Open-Meteo for hourly cloud cover, from a day back to three days ahead, at the given place rounded to 0.1°. Answers are cached for 30 minutes. It is called only when the user turns the cloud forecast on ([lib/clouds.ts](../lib/clouds.ts), [hooks/use-clouds.ts](../hooks/use-clouds.ts)).

### Bundled assets

Earth textures (Blue Marble day, Black Marble night, GEBCO relief), the Yale Bright Star Catalogue packed into `public/data/stars.bin` by [scripts/build-stars.py](../scripts/build-stars.py), and the NASA ISS and Hubble models (`public/models`, made by [scripts/build-models.sh](../scripts/build-models.sh)).

The place list for finding a location by name is `public/data/cities.json`, made by [scripts/build-cities.py](../scripts/build-cities.py) from [GeoNames](https://www.geonames.org) (CC BY 4.0): every place of 100,000 people or more and every capital, about 6,400 in all, largest first. It is fetched the first time a name is typed (about 110 KB compressed) and searched in the browser ([lib/places.ts](../lib/places.ts)), accents and case ignored, so what is typed never leaves the device.

## Positions

Every position comes from **SGP4**, the propagator the public elements are fitted for, via satellite.js ([lib/orbit/propagate.ts](../lib/orbit/propagate.ts), [lib/orbit/omm.ts](../lib/orbit/omm.ts)).

Running SGP4 for 17,000 objects at 60 frames a second would be wasteful. The `Swarm` ([lib/swarm.ts](../lib/swarm.ts)) splits the work:

- **The propagator worker** ([lib/worker/propagator.worker.ts](../lib/worker/propagator.worker.ts)) runs full SGP4 for the whole catalogue a few times a second, and returns positions and velocities in transferable arrays.
- **Between answers**, the main thread extrapolates each object with `p + v·dt + a·dt²/2` under point-mass gravity. For a low orbit this stays within about a kilometre for a minute of simulated time.
- **Beyond a minute** (when time runs at up to an hour a second), the polynomial would drift tens to hundreds of kilometres. Each object then follows its Keplerian ellipse ([lib/orbit/kepler.ts](../lib/orbit/kepler.ts)), so fresh answers never snap the dots back.

Positions live in one `Float32Array` that goes straight to the GPU. The same array is read by picking and by the "Overhead now" list. That list ([lib/overhead.ts](../lib/overhead.ts)) turns every position into elevation and azimuth for the observer, on the WGS-84 ellipsoid with the geodetic vertical. It also tests each one against Earth's shadow, all in a few milliseconds.

The scene frame is ECI scaled to Earth radii, with y along Earth's axis ([lib/orbit/frames.ts](../lib/orbit/frames.ts)). The Earth is drawn as the WGS-84 ellipsoid and turned by Greenwich sidereal time, so a point placed by latitude and longitude lands on the right spot of the texture.

**Earth's shadow** is a cylinder ([lib/orbit/sun.ts](../lib/orbit/sun.ts)). That is good to a few seconds at shadow entry and exit for low orbits.

## Passes and sightings

[lib/orbit/passes.ts](../lib/orbit/passes.ts) predicts passes for one satellite:

1. It steps through time and watches the elevation.
2. It bisects each horizon crossing to a second.
3. It finds the peak by golden-section search.
4. It classes each pass as visible, daylight or eclipsed. A pass is **visible** when, for some part of it, the satellite is sunlit and the Sun is at least 6° below the observer's horizon. That part is reported as `visibleFrom` / `visibleUntil`.

The Passes tab covers three days for low orbits and two for others, peaks above 10°.

The **Tonight** list ([lib/tonight.ts](../lib/tonight.ts), [hooks/use-sightings.ts](../hooks/use-sightings.ts)) runs the same prediction in a worker, over a day. It covers:

- the stations and Hubble, looked for five days ahead, so an empty night can say when the next one comes;
- CelesTrak's "bright" group;
- the satellites the reader has starred;
- one satellite from the middle of each Starlink train ([lib/trains.ts](../lib/trains.ts)). A train is a launch with at least eight Starlinks whose ascending nodes lie within 4° of each other and which span no more than 60° along the orbit.

Results stream back in batches, the stations first. **Add all to calendar** writes every pass still ahead as one `.ics` file with an event each ([lib/ics.ts](../lib/ics.ts)). They are kept for 15 minutes, so returning to the tab does not recalculate.

**Brightness** ([lib/orbit/magnitude.ts](../lib/orbit/magnitude.ts)) is a standard magnitude (at 1,000 km, half lit), corrected for range and phase angle with a diffuse-sphere model. Standard magnitudes are set for the objects people look for: the ISS, Tiangong, Hubble and a few others. The rest get no estimate.

## The Sun, Moon and planets

- **The Sun** comes from the Astronomical Almanac's low-precision formula ([lib/orbit/sun.ts](../lib/orbit/sun.ts)).
- **The Moon** comes from the Astronomical Almanac's low-precision formula, good to about 0.3° ([lib/orbit/moon.ts](../lib/orbit/moon.ts)). Its phase gives the lit fraction, and its brightness follows Allen's phase formula.
- **The planets** ([lib/orbit/planets.ts](../lib/orbit/planets.ts)) come from JPL's approximate Keplerian elements (Standish), valid from 1800 to 2050. The method:
  1. solve Kepler's equation for each planet and for the Earth–Moon barycentre;
  2. take the difference to get the geocentric position;
  3. precess it to the ecliptic of date, then rotate it to the equator;
  4. compute magnitudes from the Astronomical Almanac formulas.

[lib/sky.ts](../lib/sky.ts) turns these into elevation, azimuth and magnitude for an observer. It keeps what is bright enough to be mistaken for a satellite (magnitude 2.5 or brighter), and finds when the sky gets dark (the Sun 6° down, the same threshold passes use). Tests check oppositions and greatest elongations against published dates.

## Close approaches, launches and decay

**Close approaches** ([lib/orbit/approaches.ts](../lib/orbit/approaches.ts)) run in their own worker:

1. **Height filter.** Only objects whose perigee–apogee range overlaps the target's, within 25 km, can come close. That leaves about a thousand objects for the ISS, rather than seventeen thousand.
2. **Sampling.** The target is propagated once, every 30 s over 24 hours. Each candidate is sampled on the same grid.
3. **The coarse distance.** The true closest approach lies at most half a step (15 s) from a sample. So a pair that passes within 25 km comes within closing speed × 15 s + 25 km at some sample. That is 300 km for most pairs, and more for the fastest, such as an elliptical orbit crossing a low one head on.
4. **Skipping ahead.** Two objects cannot close faster than the sum of their top speeds (vis-viva at perigee). So from a sample thousands of kilometres apart, the samples that could not come within the coarse distance are skipped. Most pairs are far apart most of the time, which makes the search about five times faster.
5. **Refining.** Each sampled minimum under the coarse distance is refined by golden-section search to the true closest approach. Those under 25 km are reported.

The result records the moment it was searched from, so the page can say when the clock has moved on from it.

**Newest launches** ([lib/lately.ts](../lib/lately.ts)) group objects by the launch part of their international designator (`1998-067A` belongs to launch `1998-067`).

**Coming down** reads each element set's first derivative of mean motion. A positive ṅ means the orbit is shrinking. The perigee loss per day is ⅔ · a · ṅ / n. An object is listed if its perigee is under 250 km and its elements are less than ten days old.

## Drawing the globe

The scene ([components/globe](../components/globe)) is React Three Fiber in `frameloop="demand"`. A `FrameDriver` asks for frames only while something moves: the clock running, the camera turning or a fly-to. A still globe costs nothing.

- **Frame pacing.** [lib/frame-pacing.ts](../lib/frame-pacing.ts) watches the gaps between frames. If the device falls behind, it lowers the pixel ratio, and it raises it again once frames keep up.
- **Satellites** are a single point cloud. Each dot's colour and brightness, including the shadow test, are worked out in the shader, so 17,000 dots cost one draw call. Picking reads the same positions.
- **The selected satellite** draws its orbit, ground track and footprint as line buffers ([lib/line-buffer.ts](../lib/line-buffer.ts)) refreshed as it moves. While a pass is open on its page, the ground it crosses from rise to set is drawn too, the naked-eye part brighter: the pass's times go through the store (`shownPass`) to the globe. The close-up view uses the NASA models for the ISS and Hubble, and stand-in models for the rest.
- **Effects** (bloom, SMAA, vignette) are optional and off by default on low-power devices ([lib/device.ts](../lib/device.ts)).
- **Pictures**: a callback copies the WebGL canvas right after a frame is drawn ([components/globe/Capture.tsx](../components/globe/Capture.tsx)). [lib/picture.ts](../lib/picture.ts) adds a caption band and saves it as a PNG. On a touch screen, it goes to the system share sheet where the browser supports sharing files (the Web Share API). If sharing is refused, it is downloaded instead.

## The sky view

[components/hud/SkyView.tsx](../components/hud/SkyView.tsx) draws the observer's sky on a 2D canvas with a 60° field of view ([lib/sky-view.ts](../lib/sky-view.ts)):

- **The phone's orientation** comes from the W3C DeviceOrientation event. The `deviceorientationabsolute` event is used where the browser has it, and iOS's `webkitCompassHeading` otherwise. iOS asks for permission, and only inside a tap.
- **The rotation** Rz(α)·Rx(β)·Ry(γ) gives the camera's direction (the device's −z). The screen's own rotation (`screen.orientation.angle`, or `window.orientation` on iOS before 16.4) turns which way is up, so landscape works too.
- **Without a sensor**, a level view is turned by dragging or the arrow keys.
- **What is drawn**: satellites come from the same overhead calculation as the list. After dark, those in shadow are drawn faint.
- **For screen readers**, the canvas is hidden. In its place, a list in words gives the view's direction and what is in it (Sun, Moon, planets, then up to 15 satellites, with whether each is sunlit), refreshed every five seconds.

## State, time and the address

- **State** is one Zustand store ([lib/store.ts](../lib/store.ts)). The parts worth keeping are saved to `localStorage`: the observer, layers, alerts, the cloud-forecast choice, starred satellites (by NORAD number, which outlives a catalogue refresh) and kilometres or miles. The unit starts as miles where the browser's locale is in the United States, the United Kingdom, Liberia or Myanmar, and kilometres elsewhere. They stay in step across tabs ([lib/prefs-storage.ts](../lib/prefs-storage.ts)).
- **The clock** ([lib/clock.ts](../lib/clock.ts)) is the simulated time: real time times a rate, paused, or set to a moment. Everything reads it, rather than `Date.now()`.
- **The address** carries the selection (`?sat=25544`). A shared link may also carry a moment (`t`) and a place (`lat`, `lon`) ([lib/share-link.ts](../lib/share-link.ts)). The moment is applied once and dropped from the address. The place is only offered, never applied by itself.
- **Time zones**: times are shown in the observer's own time zone, looked up from the coordinates with a bundled time-zone map ([lib/time-zone.ts](../lib/time-zone.ts)).

## Offline, alerts and installing

[public/sw.js](../public/sw.js) is a hand-written service worker:

- **Hashed build files** (`/_next/static`) are answered from the cache first.
- **Textures, models and stars** are answered from the cache, then refreshed behind.
- **The page and `/api/*`** go to the network first, with the cached copy as the fallback offline.
- **Worker scripts** are answered with address-less copies. Turbopack starts every worker from one shared bootstrap that reads its code's name from its own address, so a cached response's address would start the wrong code.

**Pass alerts** ([lib/alerts.ts](../lib/alerts.ts), [lib/notify.ts](../lib/notify.ts), [hooks/use-pass-alerts.ts](../hooks/use-pass-alerts.ts)) are timers set five minutes before each pass. They fire as service-worker notifications where possible, so clicking one focuses the app on that satellite. They fall back to page notifications otherwise. A hidden tab also flags its title. Alerts need the app open somewhere: there is no push server.

**Installing** uses the web app manifest ([app/manifest.ts](../app/manifest.ts)) and the browser's install prompt, offered as **Install** when the browser allows it.

## Security

[next.config.ts](../next.config.ts) sets a strict Content Security Policy:

- scripts, styles, fonts, images, workers and connections are all limited to the app's own origin, so every outside service is reached through its server routes;
- `object-src 'none'`;
- a Permissions-Policy that allows geolocation and nothing else of note;
- `nosniff`, a strict referrer policy and a same-origin opener policy.

User input that reaches the server, such as the coordinates for the cloud forecast and the catalogue number for a SATCAT record, is validated before it is used.

## Code layout

| Folder                                  | What is in it                                                                                         |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| [app](../app)                           | The page, layout, manifest, social image, global styles and design tokens, and the API routes         |
| [components/globe](../components/globe) | The 3D scene: Earth, satellites, the selected satellite, Sun, Moon, stars, camera, picking, effects   |
| [components/hud](../components/hud)     | Everything around the globe: masthead, time bar, side pages, dialogs, sky view                        |
| [components/ui](../components/ui)       | Shared controls built on Radix UI                                                                     |
| [hooks](../hooks)                       | React hooks: clock, URL sync, shortcuts, sightings, clouds, alerts, service worker, install prompt    |
| [lib](../lib)                           | Everything that is not React: store, clock, search, filters, formatting, alerts, sharing, sky, trains |
| [lib/orbit](../lib/orbit)               | The astronomy: SGP4 wrappers, frames, passes, magnitudes, Sun, Moon, planets, Kepler, approaches      |
| [lib/catalog](../lib/catalog)           | CelesTrak fetching and caching, categories, the wire format, SATCAT                                   |
| [lib/worker](../lib/worker)             | The three workers (propagator, sightings, approaches) and their message types                         |
| [public](../public)                     | The service worker, icons, textures, models and star data                                             |
| [scripts](../scripts)                   | Builders for the star catalogue, place list and 3D models, and the browser smoke test                 |

Tests sit beside the code they test (`*.test.ts`). The astronomy is checked against known values, for example satellite.js look angles, published oppositions and elongations, and shadow entry and exit. [lib/docs.test.ts](../lib/docs.test.ts) checks that every link in the README and these documents points to a file and section that exist, so the documents cannot silently fall out of step with the code's layout.

## Developing

```bash
npm install
npm run dev            # http://localhost:3000
npm run check          # types, lint and tests
npm run build          # production build
npm run format         # Prettier
npm run smoke          # the main paths in headless Chrome, against a running app
```

- Node 22.13 or newer.
- Tests run in Node with Vitest (`npm test`, or `npm run test:watch`).
- `EPHEMERIS_CACHE_DIR` moves the CelesTrak cache folder.
- The app works from a cold cache. The first catalogue load fetches every group from CelesTrak, which takes a few seconds.
- `npm run smoke` ([scripts/smoke.mjs](../scripts/smoke.mjs)) drives the app in headless Chrome through the DevTools protocol, with no extra packages. It finds and stars the ISS, opens a pass, opens and closes the sky view, sets a place by name and switches to miles, and fails on any step that does not work or any uncaught error. Start the app first (`npm run build && npm start`, or `npm run dev`); pass another address as `npm run smoke -- http://localhost:3411`, and set `CHROME_PATH` if Chrome is somewhere unusual. It is not part of the CI run on each push, because it loads the live catalogue from CelesTrak; the **Smoke test** workflow ([.github/workflows/smoke.yml](../.github/workflows/smoke.yml)) runs it by hand from GitHub's Actions tab, against a fresh build or a deployed address.

### Deploying

Any host that runs Next.js on Node works; Vercel's free plan is enough for a personal site. Import the repository and keep the detected settings: `engines` in `package.json` selects Node 22. The API routes are cached at the edge (the catalogue for two hours), so they rarely run, and each new visitor downloads about 3 to 5 MB, after which the service worker serves it. A static host such as GitHub Pages will not do: the content security policy only allows data from the app's own origin, and the CelesTrak cache lives on the server. Set `NEXT_PUBLIC_SITE_URL` to the site's address if it is not the Vercel project's own production address: the share previews, `robots.txt` and the sitemap use it ([lib/site.ts](../lib/site.ts)).
