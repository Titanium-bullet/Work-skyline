# Titanium Skyline

Visualize your browsing history as a 3D night-city skyline. Every website becomes a building — its height reflects time spent, its color reflects category. Your browser, built as a city.

The project runs as a **Manifest V3 Chrome extension** and reads real data directly from `chrome.history`. No backend server, no database, and no network requests of any kind — everything it needs ships inside the extension.

---

## How It Works

```
chrome.history API  ──►  historyProvider aggregation  ──►  SiteData[]  ──►  React + Three.js 3D city
 (today's visits)        (group by domain / estimate)       (existing model)   (Scene / City / Building)
```

1. The extension calls `chrome.history.search()` to fetch all of **today's** visits.
2. Each URL is parsed into a domain and grouped; visit counts are tallied.
3. Every visit is placed on a single global timeline and dwell time per site is estimated via the **visit-gap method**.
4. Sites served from the studio's own hosts (`titanium-bullet.github.io/*`, `*.titanium-bullet.workers.dev`) are set aside and rolled up into one landmark, the **Titanium World Trade Center**.
5. `name / category / buildingStyle / lastVisit / peakHour / hourly` are derived for everything else; sites are sorted by usage and the top 19 are kept (the city's plot count).
6. `App.tsx` feeds the data into the 3D rendering pipeline to build the city.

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
4. Click the **Titanium Skyline** icon in the toolbar. The skyline opens in a **full browser tab**, built from your real browsing history.

> The icon opens a tab rather than a toolbar popup on purpose: Chrome caps popups at 800×600 px, which is too small for the city (see [Small windows](#small-windows--the-summary) for what such a window gets instead). The **⛶** button next to the date badge switches to true full screen (browser chrome hidden); `Esc` leaves it.
>
> After changing code: run `npm run build` again, then click the reload icon on the extension's card in `chrome://extensions`.

### Option 2: Local dev preview (uses sample data)

```bash
npm install
npm run dev          # starts the Vite dev server
```

The dev server is a regular web page without access to `chrome.history`, so it **automatically falls back** to the sample data in `src/data/mockData.ts`. Ideal for iterating on the 3D rendering and UI. The badge in the corner reads **"Demo · Sample data"** so it is never mistaken for real history.

> The sample dataset is used **only** on the dev page. Inside the extension the skyline shows real history, an explicit "No skyline yet" empty state, or an error with a retry button — never made-up sites.

---

## The Landmark — Titanium World Trade Center

One tower in the city is not a website. The **Titanium World Trade Center** is the studio's own monument, modelled on One World Trade Center: a slender tapering glass tower whose square base turns into a roof square rotated 45° through eight flat triangular faces, standing on a glass podium, with a long lit spire and a pulsing beacon. It always stands — a landmark does not come and go — and it lights up with the studio's output:

- **The studio's sites count as one site.** Every page under `https://titanium-bullet.github.io/` and on every `*.titanium-bullet.workers.dev` subdomain is counted together — one time, one visit count, one hourly chart — instead of taking skyline plots and without being ranked against other sites. There is no breakdown by host or page, and no page is named.
- **Its lights come on as you work.** Time on the studio's sites turns lights on across the tower — the more time, the more floors, in scattered storeys the way a real tower looks at night. 120 minutes lights every floor. The crown, the podium and the spire are always lit.
- **Its light is one colour.** Platinum white, like the brand, so the tower reads as the titanium one among the city's neon.
- **It opens like any other tower — and its "Open" is a portal.** Click the tower, or the ★ row at the top of the Skyline Census, for the same panel any tower has: Time Today, Visits, Avg / Visit, Peak Hour, the hourly chart (plus how many floors are lit), and a **Focus** button that flies the camera to it. The only difference is **Open ↗**, which leads to the studio's blog, `https://titanium-bullet.github.io/`, rather than to a site of its own.

---

## Small Windows — the Summary

The city, and the landmark in particular, are never scaled down to fit a small window. Below **1024 × 640** (`SKYLINE_MIN` in `src/components/selection.ts`) the 3D canvas is not mounted at all — nothing is rendered, so nothing costs battery — and the window gets a summary instead (`src/components/Summary.tsx`):

- why there is no city, and **Open the full-screen skyline**: the one way in, drawn in the brand's metal — a steel bezel, the label in the title's platinum shimmer and serif. It asks the browser for full screen; where full screen is refused it opens the skyline in a new tab instead. Either way the skyline also comes on in the current window, with a **Summary** button to come back.
- today's three headline numbers — Total Focus, Sites, Visits (the studio's time included) — in deep-navy cards. Nothing else: the page ends there.

One centred column, vertically centred when there is room; it fits a single screen from 560 × 420 up, and narrower windows scroll.

Growing the window past the threshold brings the city back by itself; the loading, empty and error states have their summary too. The dev preview behaves the same way.

---

## Data Notes

### How `minutes` (dwell time) is calculated

`chrome.history` records *when* a site was visited, not how long you stayed. This project uses the **visit-gap method** to approximate dwell time:

- Line up all visits across all sites on a single global timeline.
- For each visit, the gap until the *next* visit (on any site) is attributed to the current site.
- Gaps longer than **30 minutes** are treated as "user away / idle" and discarded.
- Gaps are summed per domain and converted to whole minutes, with a minimum of 1 minute.

This is a reasonable approximation that correctly reflects relative usage intensity between sites, but it is not exact tracking.

### How `peakHour` and `hourly` are calculated

The same per-gap attribution is also bucketed by hour of the day (a gap that crosses an hour boundary is split between the two hours). **Peak Hour** is the hour with the most *time spent* — not the most visits, since one long reading session is a single visit. The **Activity · Today, by hour** chart in the detail panel plots the same 24 buckets.

### How sites are grouped

A site is its hostname: `www.github.com` and `github.com` are one site, ports are not part of the name (`localhost:3000` and `localhost:5173` share a tower), and `http`/`https` are not distinguished either. What *is* remembered is where the site was last visited — scheme and port included — so the detail panel's **Open ↗** leads back to `http://localhost:3000` rather than to `https://localhost/`. Sites with equal time are ranked by visits, then alphabetically, so the skyline does not reshuffle between reloads.

### How `category` is determined

See `src/data/categories.ts`:

- A built-in host → category map for popular sites (GitHub→dev, Gmail→work, YouTube→entertainment, Zhihu→social, …).
- Otherwise the host's own words are matched against keyword rules. Generic short keywords (`api`, `git`, `dev`, `tv`, `post`, …) only match as whole words, so `capitalone.com` is not filed under *dev* for containing "api"; distinctive ones (`learn`, `news`, `tube`, …) also match as a prefix or suffix.
- Otherwise the registrable site is looked up (`team-acme.notion.so` → `notion.so`, handling two-level suffixes such as `co.uk` / `com.au`). A keyword in the host outranks the root, so `pt.stackoverflow.com` is *dev* by the word "stack" before the root is ever consulted.
- Anything still unmatched defaults to `work`.

### How the display name is determined

Well-known hosts use their proper brand name (`github.com` → "GitHub", `mail.google.com` → "Gmail", `news.ycombinator.com` → "Hacker News"). Everything else is the registrable label, title-cased; a meaningful subdomain is kept in parentheses so towers that share a site stay apart (`zh.wikipedia.org` → "Wikipedia (zh)", `team-acme.notion.so` → "Notion (team-acme)").

### Time range

By default it covers **today, from 00:00 to the current moment**. If you've browsed little today the city will be sparse — visit a few more sites and reopen the extension to see more buildings.

### Categories & building styles

| Category | Color |
|---|---|
| Work / Dev / Social / Entertainment / Learning / News | Blue / Purple / Orange / Pink / Green / Yellow |

Building style (tower, stepped, cylinder, twin, spire, L-shape, house) is assigned **deterministically** from a hash of the domain, so the same site always looks the same across reloads. Sites below a usage threshold (`HOUSE_THRESHOLD`) render as low-rise suburban houses; the detail panel reports the style that is actually drawn.

---

## Project Structure

```
titanium-skyline/
├── public/
│   ├── manifest.json          # MV3 extension manifest (copied into dist/ at build)
│   ├── background.js          # Toolbar click → open the skyline in a tab
│   └── icons/                 # Toolbar / store icons (16 / 32 / 48 / 128)
├── src/
│   ├── App.tsx                # Top-level: loads real history, picks city or summary, loading / empty / error states
│   ├── main.tsx
│   ├── index.css              # Theme, brand title, Playfair Display
│   ├── assets/
│   │   ├── logo.png           # Brand mark shown in the top bar
│   │   └── fonts/             # Playfair Display (bundled, SIL OFL)
│   ├── components/
│   │   ├── Scene.tsx          # Three.js Canvas, lights, local environment, camera rig
│   │   ├── City.tsx           # Places sites on the city plan, renders Building + Landmark
│   │   ├── Building.tsx       # Single building (6 styles + house)
│   │   ├── Landmark.tsx       # Titanium World Trade Center: faceted glass tower, spire, lit floors
│   │   ├── Overlay.tsx        # UI layer over the city: stat cards, census, filters, tooltips, detail panels
│   │   ├── Summary.tsx        # What a window too small for the city gets instead
│   │   ├── hud.tsx            # Pieces both layouts share: brand, feed badge, stat cards
│   │   ├── selection.ts       # Hover target, selection (tower or landmark), and the smallest window for the city
│   │   ├── Environment.tsx    # Decorative environment
│   │   ├── Filler.tsx         # Filler decoration
│   │   └── ErrorBoundary.tsx  # Keeps a WebGL failure from blanking the page
│   └── data/
│       ├── historyProvider.ts     # Core: chrome.history → sites, plus the studio's sites counted as one
│       ├── historyProvider.test.ts # Tests: aggregation, dwell-gap math, hourly buckets, cap, top-N, studio roll-up
│       ├── studio.ts              # Studio hosts, the one key they are counted under, the portal URL, lit floors
│       ├── studio.test.ts         # Tests: GitHub Pages / Workers hosts, look-alikes, lit floors
│       ├── cityLayout.ts          # The city plan: plots, the landmark's plot, MAX_SITES
│       ├── cityLayout.test.ts     # Tests: plot count, spacing, streets, symmetry
│       ├── categories.ts          # Host → category map, keyword rules, display names
│       ├── categories.test.ts     # Tests: known mappings, www./case, subdomain, keyword fallback
│       ├── mockData.ts            # Data model, category metadata, sample data (dev page only)
│       └── mockData.test.ts       # Tests: formatting + sample dataset integrity
│   ├── vite-env.d.ts         # Vite's client typings (asset imports)
│   └── utils/
│       └── mergeParts.ts      # Bakes same-material parts into one geometry (one draw call)
├── vite.config.ts             # singlefile removed (MV3 CSP requires external scripts)
├── vitest.config.ts           # Vitest config (node env, matches src/**/*.test.ts)
└── tsconfig.json
```

> Tests (Vitest) cover the data layer end-to-end: host classification, display
> names, the visit-gap dwell estimation, the 30-min idle cap, per-hour
> splitting, peak-hour derivation, the top-19 truncation, whole-day totals,
> URL-protocol filtering, host grouping, the studio roll-up, and the city plan. Run them with `npm test` (or `npm run test:watch` for
> watch mode). The tests inject a fake `chrome.history` global, so no real
> browser is needed.

---

## Tech Stack

- **React 19** + **TypeScript 5.9**
- **Three.js** (via `@react-three/fiber` + `@react-three/drei`)
- **Vite 7** build
- **Tailwind CSS 4**
- **Chrome Extension Manifest V3**

---

## Limitations & Notes

- **Dwell time is approximate**: Constrained by what `chrome.history` exposes, `minutes` is an estimate, not precise tracking.
- **Richer history looks better**: Data covers "today" only; the city is most impressive after a full day of browsing.
- **Top 19 towers**: The skyline shows the 19 ordinary sites with the most time, besides the landmark. The headline stats (Total Focus, Sites, Visits) cover *every* site visited today, the studio's included.
- **Privacy**: All data processing happens locally inside your browser. The extension makes no network requests — nothing is uploaded anywhere, and it works fully offline.

---

## Performance

The scene is cheap to draw by construction — the whole frame is about **190 draw calls**, landmark included (it was ~1,400 before the scenery was merged):

- **Static scenery is merged.** Roads, markings, curbs, lamps, trees, bushes, the reed and rock details and all 20 filler towers are each baked into one geometry per material ([`mergeParts`](src/utils/mergeParts.ts)), so a family of parts costs one draw call instead of one per part.
- **Birds are instanced.** The three flocks are three `InstancedMesh` draws (bodies, left wings, right wings) whose matrices are recomputed each frame.
- **Shadows render on demand.** Nothing that casts a shadow moves unless a tower is being hovered, so the 2048² shadow map is drawn only when the towers change or a hover animation runs.
- **History lookups run concurrently.** `chrome.history.getVisits` is called once per URL; on a 1,000-URL day that takes ~0.15 s instead of ~0.6 s.
- **The cursor tooltip never re-renders React.** Its position is written to the DOM directly on `mousemove`.

None of this changes what is drawn: the optimised build was compared frame-for-frame against the previous one from six viewpoints with the animation clock frozen, and the frames differ only by a few hundred anti-aliasing pixels out of 1.3 million.

---

## Branding

The title uses **Playfair Display** with a cool platinum shimmer — the same treatment as [Titanium Gaze Museum](https://github.com/Titanium-bullet/Titanium-gaze-museum). The font ships with the extension (`src/assets/fonts`, SIL Open Font License), so no font service is contacted at runtime. The summary page's one button is made of the same metal — a steel bezel, the label in that shimmer and serif — and its three numbers sit in deep-navy cards (`src/index.css`).

---

## Available Scripts

| Command | Description |
|---|---|
| `npm install` | Install dependencies |
| `npm run dev` | Start the dev server (sample data) |
| `npm run build` | Build the extension into `dist/` |
| `npm run preview` | Preview the build output |
| `npm run typecheck` | Type-check the whole project (`tsc --noEmit`) |
| `npm test` | Run the data-layer test suite once (Vitest) |
| `npm run test:watch` | Run tests in watch mode (re-runs on file change) |

---

## Easter Eggs

The skyline isn't just buildings — look closely and the city is alive. All of
these are purely decorative and show up in the `npm run dev` preview, so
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
