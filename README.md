# Work Skyline

Visualize your browsing history as a 3D night-city skyline. Every website becomes a building — its height reflects time spent, its color reflects category. Your browser, built as a city.

The project runs as a **Manifest V3 Chrome extension** and reads real data directly from `chrome.history`. No backend server, no database required.

---

## How It Works

```
chrome.history API  ──►  historyProvider aggregation  ──►  SiteData[]  ──►  React + Three.js 3D city
 (today's visits)        (group by domain / estimate)       (existing model)   (Scene / City / Building)
```

1. The extension calls `chrome.history.search()` to fetch all of **today's** visits.
2. Each URL is parsed into a domain and grouped; visit counts are tallied.
3. Every visit is placed on a single global timeline and dwell time per site is estimated via the **visit-gap method**.
4. `name / category / buildingStyle / lastVisit / peakHour` are derived; sites are sorted by usage and the top 18 are kept (the city's slot limit).
5. `App.tsx` feeds the data into the existing 3D rendering pipeline to build the city.

---

## Getting Started

### Option 1: Load as a Chrome extension (recommended — uses real data)

```bash
npm install
npm run build        # outputs to dist/
```

Then in Chrome:

1. Open `chrome://extensions`
2. Enable **Developer mode** (top-right toggle)
3. Click **"Load unpacked"** and select the project's `dist/` directory
4. Click the **Work Skyline** icon in the toolbar to see a city generated from your real browsing history

> After changing code: run `npm run build` again, then click the reload icon on the extension's card in `chrome://extensions`.

### Option 2: Local dev preview (uses mock data)

```bash
npm install
npm run dev          # starts the Vite dev server
```

The dev server is a regular web page without access to `chrome.history`, so it **automatically falls back** to the sample data in `src/data/mockData.ts`. Ideal for iterating on the 3D rendering and UI.

---

## Data Notes

### How `minutes` (dwell time) is calculated

`chrome.history` records *when* a site was visited, not how long you stayed. This project uses the **visit-gap method** to approximate dwell time:

- Line up all visits across all sites on a single global timeline.
- For each visit, the gap until the *next* visit (on any site) is attributed to the current site.
- Gaps longer than **30 minutes** are treated as "user away / idle" and discarded.
- Gaps are summed per domain and converted to whole minutes, with a minimum of 1 minute.

This is a reasonable approximation that correctly reflects relative usage intensity between sites, but it is not exact tracking.

### How `category` is determined

See `src/data/categories.ts`:

- A built-in domain → category map for popular sites (GitHub→dev, Gmail→work, YouTube→entertainment, …).
- Unmatched domains fall back to keyword heuristics on the domain string (contains `mail/docs` → work, contains `tube/video` → entertainment, …).
- Anything still unmatched defaults to `work`.

### Time range

By default it covers **today, from 00:00 to the current moment**. If you've browsed little today the city will be sparse — visit a few more sites and reopen the extension to see more buildings.

### Categories & building styles

| Category | Color |
|---|---|
| Work / Dev / Social / Entertainment / Learning / News | Blue / Purple / Orange / Pink / Green / Yellow |

Building style (tower, stepped, cylinder, twin, spire, L-shape, house) is assigned **deterministically** from a hash of the domain, so the same site always looks the same across reloads. Sites below a usage threshold render as low-rise suburban houses.

---

## Project Structure

```
work-skyline/
├── public/
│   └── manifest.json          # MV3 extension manifest (copied into dist/ at build)
├── src/
│   ├── App.tsx                # Top-level: async-loads real history, falls back to mock
│   ├── main.tsx
│   ├── index.css
│   ├── components/
│   │   ├── Scene.tsx          # Three.js Canvas, lights, camera
│   │   ├── City.tsx           # City layout (GRID slots, height mapping)
│   │   ├── Building.tsx       # Single building (6 styles + house)
│   │   ├── Overlay.tsx        # UI layer: stat cards, chart, filters, detail panel
│   │   ├── Environment.tsx    # Decorative environment
│   │   └── Filler.tsx         # Filler decoration
│   └── data/
│       ├── historyProvider.ts # Core: chrome.history → SiteData[] aggregation
│       ├── historyProvider.test.ts # Tests: aggregation, dwell-gap math, cap, top-N, URL filter
│       ├── categories.ts      # Domain → category map + heuristics
│       ├── categories.test.ts # Tests: known mappings, www./case, subdomain, keyword fallback
│       ├── mockData.ts        # Data model, category metadata, mock data (fallback)
│       └── mockData.test.ts   # Tests: formatMinutes + mock dataset integrity
├── vite.config.ts             # singlefile removed (MV3 CSP requires external scripts)
├── vitest.config.ts           # Vitest config (node env, matches src/**/*.test.ts)
└── tsconfig.json
```

> Tests (Vitest) cover the data layer end-to-end: domain classification, the
> visit-gap dwell estimation, the 30-min idle cap, peak-hour derivation, the
> Top-18 truncation, and URL-protocol filtering. Run them with `npm test`
> (or `npm run test:watch` for watch mode). Production code is untouched — the
> tests inject a fake `chrome.history` global, so no real browser is needed.

---

## Tech Stack

- **React 19** + **TypeScript 5.9**
- **Three.js** (via `@react-three/fiber` + `@react-three/drei`)
- **Vite 7** build
- **Tailwind CSS 4**
- **Chrome Extension Manifest V3**

---

## Limitations & Notes

- **Popup size**: The extension opens as a popup by default; drag the edge to resize. For a full-screen new-tab experience, switch `manifest.json` to `chrome_url_overrides` or have the action open a new tab.
- **Dwell time is approximate**: Constrained by what `chrome.history` exposes, `minutes` is an estimate, not precise tracking.
- **Richer history looks better**: Data covers "today" only; the city is most impressive after a full day of browsing.
- **Privacy**: All data processing happens locally inside your browser. Nothing is ever uploaded to any server.

---

## Available Scripts

| Command | Description |
|---|---|
| `npm install` | Install dependencies |
| `npm run dev` | Start the dev server (mock data) |
| `npm run build` | Build the extension into `dist/` |
| `npm run preview` | Preview the build output |
| `npm test` | Run the data-layer test suite once (Vitest) |
| `npm run test:watch` | Run tests in watch mode (re-runs on file change) |

---

## Easter Eggs

The skyline isn't just buildings — look closely and the city is alive. All of
these are purely decorative and show up in the `npm run dev` mock preview, so
they're screenshot-ready without a full browsing day.

- **Bird flocks** — three flocks circle the city overhead at different altitudes
  and radii. Each bird flaps its wings on its own phase offset, so the flock
  never moves in perfect sync. Look up between the towers.
- **Airplane** — a single plane traces a wide orbit high above the skyline,
  kitted out with a full set of aviation lights: steady nav lights (green
  starboard, red port, white tail), a slow-flashing red anti-collision beacon,
  double-flash white wingtip strobes, and a faint contrail trailing behind.
- **Boat** — a tiny boat drifts around the lake at the center of Central Park,
  gently bobbing on the swell and rocking on its turn, cabin glowing warm and a
  pale bow light leading the way.
